import { useEffect, useState } from "react";
import { Image } from "expo-image";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/presentation/components/common/AppIcon";
import { AuthFormField } from "@/presentation/components/customer/auth/AuthFormField";
import { UserAvatar } from "@/presentation/components/customer/layout/UserAvatar";
import {
  AccountButton,
  AccountFeedback,
  AccountScreen,
  accountStyles as S,
} from "@/presentation/components/customer/profile/AccountUi";
import { useCustomerAuth } from "@/presentation/hooks/customer/useCustomerAuth";
import {
  useAccountAction,
  useProfileSnapshot,
} from "@/presentation/hooks/customer/useCustomerProfile";
import { useAvatarEditor } from "@/presentation/hooks/customer/useAvatarEditor";
import { profileStore } from "@/presentation/stores/profile.store";
import { validateFullName } from "@/shared/utils/profile.utils";
import { CustomerTheme as C } from "@/shared/constants/customerTheme.constants";

export function EditProfilePage() {
  const profile = useProfileSnapshot();
  return (
    <AccountScreen title="Thông tin cá nhân" returnTo="/account/edit">
      <ProfileForm key={profile.sessionId} />
    </AccountScreen>
  );
}
function ProfileForm() {
  const auth = useCustomerAuth();
  const profile = useProfileSnapshot();
  const action = useAccountAction(profile.sessionId);
  const avatar = useAvatarEditor(profile.sessionId);
  const [fullName, setFullName] = useState(auth.user?.fullName ?? "");
  const [dirty, setDirty] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => {
    if (!dirty) setFullName(auth.user?.fullName ?? "");
  }, [auth.user?.fullName, dirty]);
  const disabled = Boolean(profile.busy) || avatar.busy;
  const save = () => {
    setSubmitted(true);
    if (validateFullName(fullName)) return;
    void action.run(
      () => profileStore.updateName(fullName),
      "Đã cập nhật họ tên.",
      () => {
        setDirty(false);
        setSubmitted(false);
      },
    );
  };
  return (
    <>
      <View style={S.card}>
        <Text style={S.sectionTitle}>Ảnh đại diện</Text>
        <View style={styles.avatarWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đổi ảnh đại diện"
            accessibilityState={{ disabled, busy: avatar.busy }}
            disabled={disabled}
            onPress={avatar.choose}
            style={({ pressed }) => [
              styles.avatar,
              pressed && !disabled && { opacity: 0.85 },
            ]}
          >
            {avatar.previewUri ? (
              <Image
                source={{ uri: avatar.previewUri }}
                style={styles.preview}
                contentFit="cover"
                accessibilityLabel="Đang cập nhật ảnh đại diện mới"
              />
            ) : (
              <UserAvatar user={auth.user} size={112} />
            )}
            <View style={styles.camera}>
              {avatar.busy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <AppIcon name="camera" size={16} color="#FFFFFF" />
              )}
            </View>
          </Pressable>
        </View>
        <AccountFeedback error={avatar.error} notice={avatar.notice} />
      </View>
      <View style={S.card}>
        <Text style={S.sectionTitle}>Thông tin tài khoản</Text>
        <AuthFormField
          label="Email"
          icon="mail"
          value={auth.user?.email ?? ""}
          editable={false}
        />
        <AuthFormField
          label="Họ và tên"
          icon="user"
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
          value={fullName}
          onChangeText={(value) => {
            setFullName(value);
            setDirty(true);
          }}
          error={submitted ? validateFullName(fullName) : undefined}
          editable={!disabled}
          returnKeyType="done"
          onSubmitEditing={save}
        />

        <AccountFeedback error={action.error} notice={action.notice} />
        <AccountButton
          title="Lưu thông tin"
          onPress={save}
          busy={profile.busy === "name"}
          disabled={
            disabled || !dirty || fullName.trim() === auth.user?.fullName
          }
        />
      </View>
    </>
  );
}
const styles = StyleSheet.create({
  avatarWrap: { alignItems: "center", paddingVertical: 5 },
  avatar: { position: "relative" },
  camera: {
    position: "absolute",
    right: -2,
    bottom: 0,
    backgroundColor: C.accent,
    borderRadius: 17,
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  preview: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: C.surface,
  },
});
