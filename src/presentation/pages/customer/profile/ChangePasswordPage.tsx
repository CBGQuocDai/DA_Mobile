import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState, type ComponentRef } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { AuthFormField } from "@/presentation/components/customer/auth/AuthFormField";
import {
  AccountButton,
  AccountFeedback,
  AccountScreen,
} from "@/presentation/components/customer/profile/AccountUi";
import {
  useAccountAction,
  useProfileSnapshot,
} from "@/presentation/hooks/customer/useCustomerProfile";
import { profileStore } from "@/presentation/stores/profile.store";
import { validatePasswordChange } from "@/shared/utils/profile.utils";

export function ChangePasswordPage() {
  const profile = useProfileSnapshot();
  return (
    <AccountScreen title="Đổi mật khẩu" returnTo="/account/password">
      <PasswordForm key={profile.sessionId} />
    </AccountScreen>
  );
}

function PasswordForm() {
  const profile = useProfileSnapshot();
  const action = useAccountAction(profile.sessionId);
  const [oldPassword, setOld] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const oldPasswordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const newPasswordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmationRef = useRef<ComponentRef<typeof TextInput>>(null);

  const clear = useCallback(() => {
    setOld("");
    setNew("");
    setConfirmation("");
    setSubmitted(false);
  }, []);
  useFocusEffect(useCallback(() => () => clear(), [clear]));

  const errors = validatePasswordChange(oldPassword, newPassword, confirmation);
  const disabled = Boolean(profile.busy);

  const save = () => {
    setSubmitted(true);
    if (errors.oldPassword) {
      oldPasswordRef.current?.focus();
      return;
    }
    if (errors.newPassword) {
      newPasswordRef.current?.focus();
      return;
    }
    if (errors.confirmation) {
      confirmationRef.current?.focus();
      return;
    }
    void action.run(
      () => profileStore.changePassword(oldPassword, newPassword, confirmation),
      "Đã đổi mật khẩu.",
      clear,
    );
  };

  return (
    <View style={styles.form}>
      <AuthFormField
        ref={oldPasswordRef}
        label="Mật khẩu hiện tại"
        icon="lock"
        password
        placeholder="Nhập mật khẩu hiện tại"
        autoComplete="current-password"
        textContentType="password"
        autoCapitalize="none"
        autoCorrect={false}
        value={oldPassword}
        onChangeText={setOld}
        error={submitted ? errors.oldPassword : undefined}
        editable={!disabled}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => newPasswordRef.current?.focus()}
      />
      <AuthFormField
        ref={newPasswordRef}
        label="Mật khẩu mới"
        icon="lock"
        password
        placeholder="Nhập mật khẩu mới"
        hint="Từ 8 đến 100 ký tự, gồm chữ hoa, chữ thường và chữ số."
        autoComplete="new-password"
        textContentType="newPassword"
        autoCapitalize="none"
        autoCorrect={false}
        value={newPassword}
        onChangeText={setNew}
        error={submitted ? errors.newPassword : undefined}
        editable={!disabled}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => confirmationRef.current?.focus()}
      />
      <AuthFormField
        ref={confirmationRef}
        label="Xác nhận mật khẩu mới"
        icon="lock"
        password
        placeholder="Nhập lại mật khẩu mới"
        autoComplete="new-password"
        textContentType="newPassword"
        autoCapitalize="none"
        autoCorrect={false}
        value={confirmation}
        onChangeText={setConfirmation}
        error={submitted ? errors.confirmation : undefined}
        editable={!disabled}
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <AccountFeedback error={action.error} notice={action.notice} />
      <View style={styles.submitRow}>
        <AccountButton
          title={
            profile.busy === "password" ? "Đang đổi mật khẩu…" : "Đổi mật khẩu"
          }
          onPress={save}
          disabled={disabled}
          busy={action.busy}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 18 },
  submitRow: { marginTop: 6 },
});
