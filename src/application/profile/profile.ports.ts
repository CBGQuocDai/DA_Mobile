import type { CustomerUser } from '@/shared/types/auth.types';
import type { CatalogBook } from '@/shared/types/catalog.types';
import type { AvatarImage, AvatarUpload, ProfileSession } from '@/shared/types/profile.types';

export interface ProfileRepository {
  updateName(fullName: string, token: string, signal: AbortSignal): Promise<CustomerUser>;
  changePassword(oldPassword: string, newPassword: string, token: string, signal: AbortSignal): Promise<void>;
  signAvatar(image: AvatarImage, token: string, signal: AbortSignal): Promise<AvatarUpload>;
  uploadAvatar(upload: AvatarUpload, image: AvatarImage, signal: AbortSignal): Promise<void>;
  commitAvatar(filePath: string, token: string, signal: AbortSignal): Promise<CustomerUser>;
  purchasedBooks(token: string, signal: AbortSignal): Promise<CatalogBook[]>;
}
export interface ProfileIdentity {
  applyProfile(user: CustomerUser, token: string, version: number): void;
  refreshProfile(signal?: AbortSignal): Promise<void>;
}
export type { ProfileSession };
