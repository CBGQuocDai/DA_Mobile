import { useEffect, useState } from "react";
import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";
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
        <View style={styles.avatar}>
          {avatar.candidate ? (
            <Image
              source={{ uri: avatar.candidate.uri }}
              style={styles.preview}
              contentFit="cover"
              accessibilityLabel="Xem trước ảnh đại diện mới"
            />
          ) : (
            <UserAvatar user={auth.user} size={112} />
          )}
        </View>
        {/* <Text style={S.description}>Chọn ảnh JPG, PNG hoặc WebP, tối đa 5 MB. Kiểm tra ảnh xem trước rồi lưu thay đổi.</Text> */}
        <AccountFeedback error={avatar.error} notice={avatar.notice} />
        <AccountButton
          title={avatar.picking ? "Đang mở ảnh…" : "Chọn ảnh đại diện"}
          secondary
          onPress={avatar.choose}
          disabled={disabled}
          busy={avatar.picking}
        />
        {avatar.candidate && (
          <>
            <AccountButton
              title={
                profile.busy === "avatar" ? "Đang lưu ảnh…" : "Lưu ảnh đại diện"
              }
              onPress={avatar.save}
              busy={profile.busy === "avatar"}
              disabled={disabled}
            />
            <AccountButton
              title="Hủy ảnh đã chọn"
              secondary
              onPress={avatar.discard}
              disabled={disabled}
            />
          </>
        )}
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
  avatar: { alignItems: "center", paddingVertical: 5 },
  preview: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: C.surface,
  },
});
