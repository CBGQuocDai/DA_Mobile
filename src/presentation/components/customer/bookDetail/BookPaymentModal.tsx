import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon } from '@/presentation/components/common/AppIcon';
import type { useBookPayment } from '@/presentation/hooks/customer/useBookPayment';
import { formatBookPrice } from '@/presentation/utils/bookDetail.utils';
import { CustomerTheme as C } from '@/shared/constants/customerTheme.constants';

type PaymentState = ReturnType<typeof useBookPayment>;

export function BookPaymentModal({ title, checkout }: { title: string; checkout: PaymentState }) {
  const { payment } = checkout;
  const [failedQr, setFailedQr] = useState(false);
  const [qrAttempt, setQrAttempt] = useState(0);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={checkout.close}>
      <SafeAreaView style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={styles.title}>Thanh toán VietQR</Text>
              <Text style={styles.description}>{title}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng thanh toán" onPress={checkout.close} style={styles.close}>
              <AppIcon name="close" size={20} color={C.secondary} />
            </Pressable>
          </View>
          <ScrollView bounces={false} contentContainerStyle={styles.content}>
            {checkout.isCreating ? (
              <View style={styles.centered}>
                <ActivityIndicator color={C.accent} />
                <Text style={styles.description}>Đang tải mã thanh toán…</Text>
              </View>
            ) : checkout.error ? (
              <>
                <Text style={styles.error} accessibilityRole="alert">{checkout.error}</Text>
                <Action title="Thử lại" onPress={checkout.open} />
              </>
            ) : payment?.status === 'PAID' ? (
              <>
                <View style={styles.centered} accessibilityLiveRegion="polite">
                  <AppIcon name="check" size={32} color={C.accent} />
                  <Text style={styles.title}>Thanh toán thành công</Text>
                  <Text style={styles.description}>Sách đã được thêm vào tủ sách của bạn.</Text>
                </View>
                <Action title="Xong" onPress={checkout.close} />
              </>
            ) : payment ? (
              <>
                <View style={styles.centered}>
                  {failedQr ? (
                    <>
                      <Text style={styles.error} accessibilityRole="alert">Không thể tải ảnh mã QR.</Text>
                      <Action title="Tải lại mã QR" onPress={() => { setFailedQr(false); setQrAttempt((attempt) => attempt + 1); }} />
                    </>
                  ) : (
                    <Image
                      key={qrAttempt}
                      source={payment.qrUrl}
                      style={styles.qr}
                      contentFit="contain"
                      accessibilityLabel="Mã VietQR thanh toán sách"
                      onError={() => setFailedQr(true)}
                    />
                  )}
                  <Text style={styles.description}>Quét mã bằng ứng dụng ngân hàng.</Text>
                </View>
                <View style={styles.details}>
                  <Text style={styles.description}>Số tiền</Text>
                  <Text selectable style={styles.amount}>{formatBookPrice(payment.amount)}</Text>
                  <Text style={styles.description}>Nội dung chuyển khoản</Text>
                  <Text selectable style={styles.code}>{payment.paymentCode}</Text>
                </View>
                <Text style={styles.status} accessibilityLiveRegion="polite">Đang chờ xác nhận chuyển khoản</Text>
                {checkout.statusError && <Text style={styles.error} accessibilityRole="alert">{checkout.statusError}</Text>}
                <Action
                  title={checkout.isChecking ? 'Đang kiểm tra…' : 'Kiểm tra thanh toán'}
                  disabled={checkout.isChecking}
                  onPress={checkout.check}
                />
              </>
            ) : null}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function Action({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.action, (pressed || disabled) && styles.disabled]}>
      <Text style={styles.actionText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0008', paddingHorizontal: 18 },
  card: { width: '100%', maxWidth: 440, maxHeight: '92%', backgroundColor: C.background, borderRadius: 22, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 18, borderBottomWidth: 1, borderColor: C.border },
  heading: { flex: 1, gap: 4 },
  title: { color: C.text, fontSize: 17, fontWeight: '800' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 18, gap: 16 },
  centered: { alignItems: 'center', gap: 8 },
  qr: { width: 218, maxWidth: '100%', aspectRatio: 1 },
  description: { color: C.secondary, fontSize: 13, lineHeight: 19 },
  details: { padding: 14, gap: 6, borderRadius: 12, backgroundColor: C.surface },
  amount: { color: C.accent, fontWeight: '800', fontSize: 20, marginBottom: 5 },
  code: { color: C.text, fontSize: 15, fontWeight: '700' },
  status: { color: C.secondary, fontWeight: '600', fontSize: 13, textAlign: 'center' },
  error: { color: C.accentDark, fontSize: 13, lineHeight: 19 },
  action: { alignItems: 'center', justifyContent: 'center', minHeight: 46, borderRadius: 12, paddingHorizontal: 12, backgroundColor: C.accent },
  actionText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  disabled: { opacity: 0.65 },
});
