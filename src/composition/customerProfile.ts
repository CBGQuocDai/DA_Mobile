import { createCustomerProfile } from "@/application/profile/createCustomerProfile";
import { createCustomerProfileService } from "@/infrastructure/api/services/customerProfile.service";
import { fetch } from "expo/fetch";
import { customerAuth } from "./customerAuth";

export const customerProfile = createCustomerProfile(
  createCustomerProfileService(fetch),
  customerAuth,
);
const syncSession = () => {
  const { user, isReady } = customerAuth.getSnapshot();
  const token = customerAuth.getAccessToken();
  customerProfile.setSession(
    isReady && user && token
      ? { userId: user.id, token, version: customerAuth.getSessionVersion() }
      : null,
  );
};
customerAuth.subscribe(syncSession);
syncSession();
