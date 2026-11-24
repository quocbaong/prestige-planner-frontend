import test from 'node:test';
import assert from 'node:assert/strict';
import { formatNotification } from './notificationFormatter.js';

test('formatNotification: converts online ticket notification away from QR and sets waiting room action', () => {
  const rawOnlineNotif = {
    id: 'ee690267-3d94-4663-83e3-fd28d2f9b232',
    type: 'approval',
    title: 'Đăng ký vé thành công',
    description: "Chúc mừng! Bạn đã đăng ký thành công vé cho sự kiện 'Hội thảo AI'. Vé điện tử và mã QR đã được tạo sẵn trong tài khoản của bạn.",
    actionLabel: 'CHI TIẾT VÉ',
    data: {
      eventId: '57095f94-a1d3-417b-9f00-f6245dedb8ba',
      registrationId: 'cc1b135e-c08e-4ce7-9e8e-0c0505d0275a',
      isOnline: true
    }
  };

  const formatted = formatNotification(rawOnlineNotif);

  assert.equal(formatted.isOnline, true);
  assert.equal(formatted.title, 'Đăng ký vé trực tuyến thành công');
  assert.equal(
    formatted.description,
    "Chúc mừng! Bạn đã đăng ký thành công vé cho sự kiện trực tuyến 'Hội thảo AI'. Quyền tham dự phòng chờ sự kiện đã sẵn sàng trong tài khoản của bạn."
  );
  assert.equal(formatted.actionLabel, 'VÀO PHÒNG CHỜ');
  assert.equal(formatted.eventId, '57095f94-a1d3-417b-9f00-f6245dedb8ba');
});

test('formatNotification: preserves offline ticket notification with QR code and ticket detail action', () => {
  const rawOfflineNotif = {
    id: 'c65fbd27-70ad-45c2-887a-1b6ed951a6b1',
    type: 'approval',
    title: 'Đăng ký vé thành công',
    description: "Chúc mừng! Bạn đã đăng ký thành công vé cho sự kiện 'Hội thể dục thể thao toàn quốc lần thứ 16'. Vé điện tử và mã QR đã được tạo sẵn trong tài khoản của bạn.",
    actionLabel: 'CHI TIẾT VÉ',
    data: {
      eventId: '49a5203b-96ac-4754-8ad9-8e2a7a265b95',
      registrationId: 'da3ceaec-aa94-491b-8d44-09fc086b04c5'
    }
  };

  const formatted = formatNotification(rawOfflineNotif);

  assert.equal(formatted.isOnline, undefined);
  assert.equal(formatted.title, 'Đăng ký vé thành công');
  assert.equal(formatted.actionLabel, 'CHI TIẾT VÉ');
  assert.ok(formatted.description.includes('Vé điện tử và mã QR'));
});
