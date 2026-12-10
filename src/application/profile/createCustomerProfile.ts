import type {
  AvatarImage,
  ProfileSession,
  ProfileSnapshot,
} from "@/shared/types/profile.types";
import {
  validateFullName,
  validatePasswordChange,
} from "@/shared/utils/profile.utils";
import type { ProfileIdentity, ProfileRepository } from "./profile.ports";

const initial: ProfileSnapshot = {
  sessionId: 0,
  userId: null,
  busy: null,
  books: null,
  isLoadingBooks: false,
  booksError: null,
};
export class ProfileCancelledError extends Error {
  constructor() {
    super("Phiên thao tác đã thay đổi.");
    this.name = "ProfileCancelledError";
  }
}

/** Account operations share one write gate and discard results from older sessions. */
export function createCustomerProfile(
  repository: ProfileRepository,
  identity: ProfileIdentity,
) {
  let snapshot = initial;
  let session: ProfileSession | null = null;
  let revision = 0;
  let write: AbortController | null = null;
  let reading: { abort: AbortController; promise: Promise<void> } | null = null;
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<ProfileSnapshot>) => {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach((listener) => listener());
  };
  const current = (version: number) => Boolean(session) && revision === version;

  const mutate = async (
    kind: NonNullable<ProfileSnapshot["busy"]>,
    work: (captured: ProfileSession, signal: AbortSignal) => Promise<void>,
  ) => {
    if (!session) throw new ProfileCancelledError();
    if (write)
      throw new Error("Một thay đổi đang được lưu. Vui lòng đợi một chút.");
    const captured = session;
    const version = revision;
    const abort = new AbortController();
    write = abort;
    publish({ busy: kind });
    try {
      await work(captured, abort.signal);
      if (!current(version) || abort.signal.aborted)
        throw new ProfileCancelledError();
    } catch (error) {
      if (!current(version) || abort.signal.aborted)
        throw new ProfileCancelledError();
      throw error;
    } finally {
      if (current(version) && write === abort) {
        write = null;
        publish({ busy: null });
      }
    }
  };

  return {
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initial,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setSession: (next: ProfileSession | null) => {
      if (
        next?.token === session?.token &&
        next?.userId === session?.userId &&
        next?.version === session?.version
      )
        return;
      revision += 1;
      session = next;
      write?.abort();
      reading?.abort.abort();
      write = null;
      reading = null;
      snapshot = {
        ...initial,
        sessionId: revision,
        userId: next?.userId ?? null,
      };
      listeners.forEach((listener) => listener());
    },
    refresh: (signal?: AbortSignal) => identity.refreshProfile(signal),
    updateName: (fullName: string) => {
      const error = validateFullName(fullName);
      if (error) return Promise.reject(new Error(error));
      return mutate("name", async (captured, signal) => {
        const user = await repository.updateName(
          fullName.trim(),
          captured.token,
          signal,
        );
        if (signal.aborted) throw new ProfileCancelledError();
        identity.applyProfile(user, captured.token, captured.version);
      });
    },
    changePassword: (
      oldPassword: string,
      newPassword: string,
      confirmation: string,
    ) => {
      const error = Object.values(
        validatePasswordChange(oldPassword, newPassword, confirmation),
      ).find(Boolean);
      if (error) return Promise.reject(new Error(error));
      return mutate("password", (captured, signal) =>
        repository.changePassword(
          oldPassword,
          newPassword,
          captured.token,
          signal,
        ),
      );
    },
    updateAvatar: (image: AvatarImage) => {
      if (image.size <= 0 || image.size > 5 * 1024 * 1024)
        return Promise.reject(new Error("Ảnh cần có dung lượng tối đa 5 MB."));
      return mutate("avatar", async (captured, signal) => {
        const upload = await repository.signAvatar(
          image,
          captured.token,
          signal,
        );
        if (signal.aborted) throw new ProfileCancelledError();
        await repository.uploadAvatar(upload, image, signal);
        if (signal.aborted) throw new ProfileCancelledError();
        const user = await repository.commitAvatar(
          upload.filePath,
          captured.token,
          signal,
        );
        if (signal.aborted) throw new ProfileCancelledError();
        identity.applyProfile(user, captured.token, captured.version);
      });
    },
    loadBooks: (): Promise<void> => {
      if (!session) return Promise.resolve();
      if (reading) return reading.promise;
      const version = revision;
      const token = session.token;
      const abort = new AbortController();
      publish({ isLoadingBooks: true, booksError: null });
      const promise = (async () => {
        try {
          const books = await repository.purchasedBooks(token, abort.signal);
          if (current(version) && !abort.signal.aborted)
            publish({
              books: Array.from(
                new Map(books.map((book) => [book.id, book])).values(),
              ),
            });
        } catch {
          if (current(version) && !abort.signal.aborted)
            publish({
              booksError:
                "Không thể tải sách đã mua. Kéo xuống hoặc chạm để thử lại.",
            });
        } finally {
          if (current(version)) {
            reading = null;
            publish({ isLoadingBooks: false });
          }
        }
      })();
      reading = { abort, promise };
      return promise;
    },
  };
}
