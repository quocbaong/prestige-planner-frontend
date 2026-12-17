import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import LandingNavbar from '@/components/common/LandingNavbar';
import LandingFooter from '@/components/common/LandingFooter';

const roleGuides = [
  {
    tag: 'Dành cho Khách tham gia',
    category: 'Khách tham gia',
    title: 'Đặt vé nhanh & Check-in không chạm',
    desc: 'Tìm kiếm sự kiện phù hợp, thanh toán trong vài giây qua PayOS/VietQR, nhận vé điện tử QR tức thì và tham gia trực tiếp hoặc qua Phòng chờ ảo.',
  },
  {
    tag: 'Dành cho Nhà tổ chức',
    category: 'Nhà tổ chức',
    title: 'Lập kế hoạch AI & Vận hành trọn gói',
    desc: 'Tạo sự kiện nhanh bằng Trợ lý AI, mở bán nhiều hạng vé, tìm thuê Đối tác dịch vụ trên Chợ dịch vụ, soát vé QR và theo dõi doanh thu minh bạch.',
  },
  {
    tag: 'Dành cho Đối tác dịch vụ',
    category: 'Đối tác dịch vụ',
    title: 'Tiếp cận đơn hàng & Đối soát rõ ràng',
    desc: 'Đăng tải gói dịch vụ sự kiện, gửi báo giá cạnh tranh cho Nhà tổ chức, trao đổi trực tiếp trên hệ thống và quản lý tiến độ bàn giao chuyên nghiệp.',
  },
];

const quickKeywords = [
  'Mua vé',
  'Mã QR',
  'VietQR',
  'Trợ lý AI',
  'Chợ dịch vụ',
  'Rút tiền',
  'Tranh chấp',
];

const faqGroups = [
  {
    num: '01',
    category: 'Khách tham gia',
    description:
      'Hướng dẫn tìm kiếm sự kiện, đặt vé trực tuyến, sử dụng vé điện tử QR khi check-in và tham gia sự kiện trực tuyến hoặc kết hợp.',
    items: [
      {
        id: 'attendee-buy-ticket',
        question: 'Làm thế nào để tìm sự kiện, đặt vé và nhận mã QR tham dự?',
        summary:
          'Toàn bộ quá trình đặt vé trên Prestige Planner được thực hiện trực tuyến và chỉ mất khoảng 1–2 phút. Ngay sau khi thanh toán thành công, vé điện tử kèm mã QR cá nhân sẽ được cấp tự động vào tài khoản của bạn.',
        details: [
          'Bước 1: Truy cập trang Sự kiện, sử dụng bộ lọc theo danh mục, thời gian diễn ra, hình thức (Trực tiếp, Trực tuyến hoặc Kết hợp) và khoảng giá để chọn chương trình phù hợp.',
          'Bước 2: Mở trang chi tiết sự kiện để xem lịch trình các phiên, diễn giả và sơ đồ/hạng vé, sau đó chọn loại vé và số lượng mong muốn.',
          'Bước 3: Kiểm tra kỹ thông tin người tham dự rồi hoàn tất thanh toán qua cổng PayOS hoặc quét mã chuyển khoản VietQR bằng ứng dụng ngân hàng.',
          'Bước 4: Vé điện tử kèm mã QR sẽ xuất hiện ngay trong mục Vé của tôi trên cả Web lẫn ứng dụng Mobile để bạn sẵn sàng mang đi check-in.',
        ],
        tip: 'Bạn nên kiểm tra lại ngày giờ và địa điểm trước khi xác nhận thanh toán để tránh nhầm khung giờ đối với các sự kiện có nhiều suất diễn.',
      },
      {
        id: 'attendee-checkin',
        question: 'Tôi cần chuẩn bị gì để check-in nhanh tại địa điểm tổ chức sự kiện?',
        summary:
          'Bạn hoàn toàn không cần in vé giấy. Khi đến khu vực đón tiếp tại sự kiện, bạn chỉ cần mở mã QR trên điện thoại để ban tổ chức quét và xác nhận vào cửa trong vài giây.',
        details: [
          'Mở mục Vé của tôi trên ứng dụng Mobile hoặc trình duyệt Web (hoặc mở đường dẫn xem vé khách mời nếu bạn được bạn bè, công ty mua hộ).',
          'Tăng nhẹ độ sáng màn hình điện thoại để thiết bị quét của ban tổ chức nhận diện mã QR nhanh và chính xác, hạn chế phải chờ đợi ở cổng.',
          'Nếu đi theo nhóm và mua nhiều vé trong cùng một đơn hàng, bạn có thể gửi riêng từng mã vé cho mỗi người để mọi người chủ động vào cửa mà không cần đợi đủ nhóm.',
        ],
        tip: 'Mỗi mã QR được hệ thống chống quét trùng, vì vậy hãy giữ kín mã QR cá nhân và không chụp ảnh đăng công khai lên mạng xã hội trước giờ diễn ra sự kiện.',
      },
      {
        id: 'attendee-hybrid',
        question: 'Sự kiện trực tuyến hoặc kết hợp (Hybrid) tham gia bằng cách nào?',
        summary:
          'Đối với các sự kiện trực tuyến hoặc kết hợp, Prestige Planner tích hợp sẵn Phòng chờ ảo ngay trên nền tảng giúp bạn theo dõi chương trình thuận tiện mà không cần cài đặt thêm công cụ phức tạp.',
        details: [
          'Sau khi đặt vé hợp lệ, nút truy cập Phòng chờ ảo sẽ tự động hiển thị trên trang chi tiết sự kiện và ngay trong thẻ vé tại mục Vé của tôi.',
          'Trước giờ khai mạc 10–15 phút, bạn có thể vào sớm để xem trước lịch trình từng phiên thảo luận, thông tin diễn giả và các thông báo quan trọng từ ban tổ chức.',
          'Khi chương trình có cập nhật khung giờ hoặc chuyển phiên, hệ thống sẽ gửi thông báo tức thì giúp bạn luôn theo kịp tiến độ sự kiện.',
        ],
      },
      {
        id: 'attendee-history-review',
        question: 'Tôi có thể lưu sự kiện quan tâm, xem lại đơn hàng và gửi đánh giá sau sự kiện không?',
        summary:
          'Có. Tài khoản Khách tham gia lưu trữ đầy đủ các sự kiện bạn yêu thích, toàn bộ lịch sử đặt vé và cho phép gửi đánh giá thực tế sau khi chương trình kết thúc.',
        details: [
          'Nhấn nút lưu trên bất kỳ sự kiện nào để gom vào danh sách yêu thích, giúp bạn dễ dàng theo dõi và quay lại đặt vé khi có thời gian.',
          'Kiểm tra lại toàn bộ trạng thái đơn hàng, thông tin thanh toán và danh sách vé đã tham dự ngay trong không gian cá nhân.',
          'Sau khi sự kiện kết thúc, bạn có thể chấm điểm và để lại nhận xét về chất lượng tổ chức để giúp Nhà tổ chức cải thiện và hỗ trợ cộng đồng chọn sự kiện tốt hơn.',
        ],
      },
    ],
  },
  {
    num: '02',
    category: 'Nhà tổ chức',
    description:
      'Tất cả thông tin về tạo sự kiện bằng Trợ lý AI, cấu hình hạng vé & lịch trình, tìm thuê Đối tác trên Chợ dịch vụ, check-in QR và quản lý tài chính.',
    items: [
      {
        id: 'organizer-ai',
        question: 'Trợ lý AI hỗ trợ lập kế hoạch và tạo sự kiện như thế nào?',
        summary:
          'Thay vì phải tự soạn thảo toàn bộ nội dung từ đầu, Nhà tổ chức chỉ cần nhập ý tưởng ngắn gọn về chủ đề, quy mô và mục tiêu — Trợ lý AI sẽ tự động phác thảo bộ khung sự kiện hoàn chỉnh để bạn tinh chỉnh.',
        details: [
          'Tự động gợi ý tiêu đề thu hút, mô tả chương trình chuyên nghiệp, giá trị nổi bật và nhóm khách mời mục tiêu.',
          'Đề xuất lịch trình chi tiết theo từng phiên hoạt động, khung thời gian hợp lý cũng như cơ cấu các hạng vé và mức giá tham khảo.',
          'Hỗ trợ xây dựng kho tri thức riêng cho sự kiện để tự động giải đáp nhanh các câu hỏi phổ biến của khách tham dự.',
          'Toàn bộ nội dung do AI gợi ý đều nằm ở dạng bản nháp — bạn toàn quyền chỉnh sửa, bổ sung hình ảnh và phê duyệt trước khi công bố mở bán.',
        ],
      },
      {
        id: 'organizer-tickets-schedule',
        question: 'Tôi có thể thiết lập nhiều hạng vé và lịch trình chi tiết cho cùng một sự kiện không?',
        summary:
          'Có. Không gian quản trị sự kiện được thiết kế linh hoạt cho cả workshop quy mô nhỏ lẫn hội nghị hàng nghìn người với nhiều loại vé và nhiều phiên diễn ra nối tiếp hoặc song song.',
        details: [
          'Tạo không giới hạn các hạng vé như Vé sớm (Early Bird), Vé tiêu chuẩn, Vé VIP hoặc Vé miễn phí, mỗi hạng vé có mức giá, số lượng phát hành và thời gian mở bán riêng.',
          'Thiết lập timeline chi tiết từng phiên thảo luận, gắn thông tin diễn giả, khung giờ và khu vực/phòng họp để khách tham dự dễ dàng theo dõi trên trang sự kiện.',
          'Theo dõi số lượng vé đã bán, số vé còn lại và tỷ lệ đăng ký theo thời gian thực ngay trên bảng điều khiển quản trị.',
        ],
      },
      {
        id: 'organizer-marketplace',
        question: 'Làm sao để tìm kiếm, so sánh báo giá và thuê Đối tác dịch vụ cho sự kiện?',
        summary:
          'Chợ dịch vụ giúp Nhà tổ chức kết nối trực tiếp với các nhà cung cấp uy tín (âm thanh, ánh sáng, địa điểm, MC, truyền thông, tiệc...) và quản lý mọi thỏa thuận tập trung tại một nơi.',
        details: [
          'Cách 1 — Chọn gói dịch vụ sẵn có: Lọc theo hạng mục, xem chi tiết mô tả, mức giá tham khảo và đánh giá từ các sự kiện trước rồi gửi yêu cầu đặt dịch vụ trực tiếp.',
          'Cách 2 — Đăng nhu cầu nhận báo giá: Mô tả yêu cầu cụ thể về quy mô, thời gian và ngân sách dự kiến để nhiều Đối tác dịch vụ gửi đề xuất báo giá cạnh tranh.',
          'Trao đổi trực tiếp qua tính năng nhắn tin tích hợp để làm rõ hạng mục, thống nhất tiến độ, chốt đơn và theo dõi trạng thái từ lúc đặt đến khi nghiệm thu bàn giao.',
        ],
      },
      {
        id: 'organizer-checkin-finance',
        question: 'Nhà tổ chức soát vé tại cửa vào và rút doanh thu bán vé bằng cách nào?',
        summary:
          'Bạn có thể check-in khách mời tốc độ cao bằng camera điện thoại và kiểm soát rõ ràng từng khoản doanh thu, chi phí dịch vụ ngay trong mục Tài chính.',
        details: [
          'Soát vé tại hiện trường: Dùng tính năng quét mã QR trên ứng dụng Mobile hoặc trình duyệt Web để xác thực vé trong tích tắc, tự động cảnh báo vé đã sử dụng và cập nhật tỷ lệ tham dự trực tiếp.',
          'Theo dõi dòng tiền minh bạch: Xem báo cáo tổng doanh thu bán vé, chi phí thuê Đối tác dịch vụ và lịch sử giao dịch tách biệt theo từng sự kiện.',
          'Gửi yêu cầu rút tiền: Nhập thông tin tài khoản nhận thanh toán và gửi lệnh rút tiền ngay trên dashboard, đồng thời theo dõi tiến trình xét duyệt và giải ngân rõ ràng.',
        ],
      },
    ],
  },
  {
    num: '03',
    category: 'Đối tác dịch vụ',
    description:
      'Cách đăng ký trở thành Đối tác dịch vụ (Vendor), đăng tải gói dịch vụ, gửi báo giá, theo dõi tiến độ bàn giao và xử lý tranh chấp đơn hàng.',
    items: [
      {
        id: 'vendor-onboarding',
        question: 'Đối tác dịch vụ (Vendor) tham gia và đăng tải gói dịch vụ như thế nào?',
        summary:
          'Các cá nhân hoặc doanh nghiệp cung cấp dịch vụ sự kiện có thể đăng ký tài khoản với vai trò Đối tác dịch vụ để tiếp cận trực tiếp các Nhà tổ chức đang có nhu cầu thực tế trên Chợ dịch vụ.',
        details: [
          'Hoàn thiện hồ sơ năng lực gồm tên đơn vị, lĩnh vực chuyên môn, hình ảnh các chương trình đã triển khai và khu vực nhận phục vụ.',
          'Đăng tải các gói dịch vụ rõ ràng về phạm vi công việc, đơn giá dự kiến, thời gian thực hiện và các điều kiện đi kèm để Nhà tổ chức dễ dàng so sánh.',
          'Thường xuyên theo dõi danh sách yêu cầu mới từ Nhà tổ chức để chủ động gửi đề xuất báo giá phù hợp và tăng tỷ lệ chốt đơn.',
        ],
      },
      {
        id: 'vendor-workflow',
        question: 'Quy trình nhận đơn, trao đổi và bàn giao dịch vụ trên hệ thống diễn ra ra sao?',
        summary:
          'Mọi đơn đặt dịch vụ đều đi qua các mốc trạng thái minh bạch từ lúc gửi báo giá cho đến khi hoàn tất bàn giao, giúp cả Đối tác và Nhà tổ chức dễ dàng kiểm soát tiến độ.',
        details: [
          'Bước 1: Tiếp nhận yêu cầu đặt gói hoặc gửi báo giá chi tiết kèm phương án triển khai cho bài đăng tìm dịch vụ của Nhà tổ chức.',
          'Bước 2: Trao đổi trực tiếp qua khung chat tích hợp để thống nhất hạng mục chi tiết, lịch lắp đặt và các yêu cầu kỹ thuật tại hiện trường.',
          'Bước 3: Sau khi Nhà tổ chức xác nhận chốt đơn và hoàn tất thanh toán, bạn cập nhật tiến độ thực hiện cho đến khi bàn giao và nghiệm thu hoàn tất.',
          'Bước 4: Theo dõi tổng doanh thu, hiệu suất từng gói dịch vụ và đánh giá từ Nhà tổ chức ngay trên dashboard quản lý tài chính riêng.',
        ],
      },
      {
        id: 'vendor-dispute',
        question: 'Khi phát sinh tranh chấp đơn đặt dịch vụ giữa Nhà tổ chức và Đối tác thì xử lý thế nào?',
        summary:
          'Prestige Planner cung cấp cơ chế ghi nhận tranh chấp trực tiếp trên từng đơn hàng nhằm bảo vệ quyền lợi chính đáng cho cả hai bên dựa trên thỏa thuận và chứng từ rõ ràng.',
        details: [
          'Bất kỳ bên nào cũng có thể mở yêu cầu tranh chấp ngay trên trang chi tiết đơn đặt dịch vụ kèm mô tả cụ thể và hình ảnh/chứng từ minh họa.',
          'Toàn bộ nội dung báo giá đã chốt, lịch sử trao đổi tin nhắn và thông tin thanh toán trên hệ thống được giữ nguyên làm căn cứ đối chiếu khách quan.',
          'Đội ngũ quản trị sẽ tiếp nhận hồ sơ, làm việc với hai bên và đưa ra phương án giải quyết công bằng, minh bạch.',
        ],
      },
      {
        id: 'vendor-reputation',
        question: 'Làm sao để gói dịch vụ của Đối tác nổi bật và tăng tỷ lệ được Nhà tổ chức lựa chọn?',
        summary:
          'Các Nhà tổ chức thường ưu tiên những Đối tác có hồ sơ rõ ràng, báo giá chi tiết và phản hồi nhanh chóng trong quá trình trao đổi.',
        details: [
          'Cung cấp đầy đủ hình ảnh thực tế từ các sự kiện đã thực hiện cùng mô tả hạng mục rõ ràng, tránh ghi thông tin chung chung.',
          'Đưa ra mức giá minh bạch kèm các tùy chọn linh hoạt theo quy mô sự kiện để Nhà tổ chức dễ cân đối ngân sách.',
          'Phản hồi tin nhắn kịp thời, bàn giao đúng tiến độ và khuyến khích Nhà tổ chức để lại đánh giá chất lượng sau mỗi đơn hàng hoàn tất.',
        ],
      },
    ],
  },
  {
    num: '04',
    category: 'Thanh toán & Vé',
    description:
      'Giải đáp chi tiết về cổng thanh toán PayOS, chuyển khoản VietQR, xử lý giao dịch chờ xác nhận, mua nhiều vé cho nhóm và chính sách hoàn/hủy.',
    items: [
      {
        id: 'payment-methods',
        question: 'Hệ thống hỗ trợ những hình thức thanh toán nào và mất bao lâu để xác nhận?',
        summary:
          'Prestige Planner hỗ trợ thanh toán trực tuyến qua cổng PayOS và chuyển khoản nhanh bằng mã VietQR chuẩn ngân hàng, áp dụng cho cả đơn mua vé sự kiện lẫn đơn đặt dịch vụ đối tác.',
        details: [
          'Hỗ trợ quét mã VietQR bằng hầu hết ứng dụng ngân hàng và ví điện tử phổ biến tại Việt Nam mà không cần gõ tay số tài khoản hay nội dung chuyển khoản.',
          'Hệ thống tự động đối soát và cập nhật trạng thái đơn hàng thành công ngay trong vài giây sau khi giao dịch chuyển khoản hoàn tất.',
          'Hiển thị rõ tổng số tiền cần thanh toán ngay tại bước xác nhận đơn hàng, cam kết không phát sinh phụ phí ẩn.',
        ],
      },
      {
        id: 'payment-pending',
        question: 'Tôi đã chuyển khoản thành công nhưng chưa thấy vé hiển thị thì phải làm sao?',
        summary:
          'Thông thường vé điện tử sẽ xuất hiện chỉ sau vài giây. Trong một số ít trường hợp ngân hàng xử lý chậm hơn bình thường, bạn có thể kiểm tra theo các bước sau:',
        details: [
          'Chờ khoảng 1–2 phút rồi tải lại trang Tóm tắt đơn hàng hoặc mở lại mục Vé của tôi trong tài khoản.',
          'Kiểm tra biên lai trên ứng dụng ngân hàng xem giao dịch đã trừ tiền thành công và giữ đúng nội dung chuyển khoản mặc định hay chưa.',
          'Nếu sau 5 phút trạng thái đơn hàng vẫn chưa cập nhật, hãy lưu lại ảnh chụp biên lai giao dịch kèm mã đơn hàng và liên hệ bộ phận hỗ trợ để được kiểm tra và cấp vé kịp thời.',
        ],
      },
      {
        id: 'payment-multi-ticket',
        question: 'Tôi có thể mua nhiều vé trong cùng một đơn hàng hoặc gửi vé cho bạn bè không?',
        summary:
          'Có. Bạn có thể đặt nhiều vé cùng lúc trong một lần thanh toán và dễ dàng chia sẻ vé riêng cho từng người đi cùng.',
        details: [
          'Mỗi vé trong đơn hàng được cấp một mã QR độc lập để từng người có thể chủ động check-in riêng mà không bắt buộc phải đến cửa cùng thời điểm.',
          'Bạn có thể gửi đường dẫn xem vé khách mời cho bạn bè hoặc đồng nghiệp để họ tự mở mã QR trên điện thoại của mình khi tới sự kiện.',
          'Lưu ý chỉ gửi đúng đường dẫn vé cho người sử dụng vé đó nhằm tránh tình trạng quét nhầm hoặc trùng lặp tại cổng soát vé.',
        ],
      },
      {
        id: 'payment-refund',
        question: 'Chính sách hủy vé, hoàn tiền hoặc đổi thông tin người tham dự được áp dụng ra sao?',
        summary:
          'Chính sách hoàn, hủy hoặc chuyển nhượng vé phụ thuộc vào quy định cụ thể của từng Nhà tổ chức và được công bố rõ trên trang chi tiết sự kiện.',
        details: [
          'Trước khi thanh toán, bạn nên xem kỹ thời gian, địa điểm, loại vé và các lưu ý tham dự mà ban tổ chức đã niêm yết.',
          'Trường hợp sự kiện bị hủy hoặc thay đổi lịch trình đột xuất từ phía Nhà tổ chức, người tham dự sẽ nhận được thông báo chính thức cùng hướng dẫn xử lý quyền lợi tương ứng.',
          'Nếu cần hỗ trợ điều chỉnh thông tin hiển thị trên vé, bạn có thể liên hệ trực tiếp Nhà tổ chức qua thông tin trên trang sự kiện.',
        ],
      },
    ],
  },
  {
    num: '05',
    category: 'Tài khoản & Bảo mật',
    description:
      'Thông tin về đăng nhập một chạm Google, đồng bộ Web & Mobile, lựa chọn vai trò phù hợp và cách chúng tôi bảo vệ dữ liệu của bạn.',
    items: [
      {
        id: 'account-login-sync',
        question: 'Tôi có thể đăng nhập nhanh bằng Google và dùng chung trên cả Web lẫn Mobile không?',
        summary:
          'Có. Bạn chỉ cần một tài khoản duy nhất để sử dụng xuyên suốt trên trình duyệt Web và ứng dụng di động Prestige Planner với toàn bộ dữ liệu được đồng bộ tức thì.',
        details: [
          'Hỗ trợ đăng nhập nhanh một chạm bằng tài khoản Google bên cạnh cách đăng ký truyền thống bằng email và mật khẩu.',
          'Mọi vé đã mua, sự kiện đã lưu, tin nhắn trao đổi và tiến độ sự kiện bạn tạo trên Web đều tự động hiển thị đầy đủ trên ứng dụng Mobile và ngược lại.',
          'Bạn có thể cập nhật họ tên, số điện thoại, ảnh đại diện và tùy chỉnh nhận thông báo bất cứ lúc nào trong mục Hồ sơ cá nhân.',
        ],
      },
      {
        id: 'account-roles',
        question: 'Tôi nên chọn vai trò nào khi đăng ký tài khoản trên Prestige Planner?',
        summary:
          'Hệ thống phân tách rõ không gian làm việc theo từng nhu cầu sử dụng để giao diện luôn gọn gàng, trực quan và tập trung đúng các tính năng bạn cần.',
        details: [
          'Khách tham gia (Attendee): Phù hợp khi bạn muốn khám phá sự kiện, đặt vé nhanh, lưu mã QR và theo dõi lịch trình tham dự.',
          'Nhà tổ chức (Organizer): Dành cho cá nhân, câu lạc bộ hoặc doanh nghiệp tạo sự kiện, mở bán vé, thuê đối tác trên Chợ dịch vụ và quản lý doanh thu.',
          'Đối tác dịch vụ (Vendor): Dành cho các đơn vị cung cấp âm thanh, ánh sáng, địa điểm, MC, truyền thông... muốn đăng gói dịch vụ và nhận đơn đặt hàng.',
        ],
      },
      {
        id: 'account-privacy',
        question: 'Thông tin cá nhân và tài khoản ngân hàng của tôi có được bảo vệ an toàn không?',
        summary:
          'Bảo vệ quyền riêng tư và an toàn giao dịch là cam kết hàng đầu tại Prestige Planner. Chúng tôi tuyệt đối không mua bán hay chia sẻ dữ liệu cá nhân cho bên quảng cáo.',
        details: [
          'Thông tin cá nhân chỉ được sử dụng đúng mục đích đăng ký vé, tổ chức sự kiện và kết nối dịch vụ; không làm phiền người dùng bằng tin nhắn rác.',
          'Dữ liệu giữa Khách tham gia, Nhà tổ chức và Đối tác được tách biệt rõ ràng — người lạ không thể xem thông tin riêng tư hay lịch sử đơn hàng của bạn.',
          'Mọi giao dịch thanh toán đi trực tiếp qua cổng PayOS và VietQR ngân hàng; hệ thống hoàn toàn không lưu số thẻ hay mật khẩu ngân hàng của bạn.',
        ],
      },
      {
        id: 'account-delete-update',
        question: 'Tôi có thể tự cập nhật thông tin cá nhân hoặc yêu cầu xóa dữ liệu tài khoản không?',
        summary:
          'Bạn luôn có toàn quyền kiểm soát thông tin cá nhân của mình trong suốt quá trình sử dụng Prestige Planner.',
        details: [
          'Chủ động chỉnh sửa họ tên, số điện thoại, ảnh đại diện và cài đặt thông báo bất kỳ lúc nào trong mục Hồ sơ cá nhân và Cài đặt tài khoản.',
          'Từ chối cung cấp các thông tin không bắt buộc hoặc tắt những nhóm thông báo không cần thiết.',
          'Khi không còn nhu cầu sử dụng nền tảng, bạn có thể gửi yêu cầu hỗ trợ kiểm tra, chỉnh sửa hoặc xóa dữ liệu tài khoản qua kênh quản trị của Prestige Planner.',
        ],
      },
    ],
  },
];

const allCategories = ['Tất cả', ...faqGroups.map((g) => g.category)];
const totalQuestions = faqGroups.reduce((sum, g) => sum + g.items.length, 0);

const FaqPage = () => {
  const [selectedCategory, setSelectedCategory] = useState('Tất cả');
  const [searchQuery, setSearchQuery] = useState('');
  const [openId, setOpenId] = useState(faqGroups[0].items[0].id);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const getCategoryCount = (category) => {
    if (category === 'Tất cả') return totalQuestions;
    const found = faqGroups.find((g) => g.category === category);
    return found ? found.items.length : 0;
  };

  const query = searchQuery.trim().toLowerCase();

  const filteredGroups = faqGroups
    .filter((group) => selectedCategory === 'Tất cả' || group.category === selectedCategory)
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !query ||
          item.question.toLowerCase().includes(query) ||
          item.summary.toLowerCase().includes(query) ||
          item.details.some((d) => d.toLowerCase().includes(query)) ||
          (item.tip && item.tip.toLowerCase().includes(query))
      ),
    }))
    .filter((group) => group.items.length > 0);

  const visibleCount = filteredGroups.reduce((sum, g) => sum + g.items.length, 0);

  const handleSelectCategory = (category) => {
    setSelectedCategory(category);
    const targetGroup =
      category === 'Tất cả'
        ? faqGroups[0]
        : faqGroups.find((g) => g.category === category);
    if (targetGroup && targetGroup.items[0]) {
      setOpenId(targetGroup.items[0].id);
    }
  };

  const handleRoleCardClick = (category) => {
    setSearchQuery('');
    handleSelectCategory(category);
    const listEl = document.getElementById('faq-content');
    if (listEl) {
      const top = listEl.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <LandingNavbar />

      <main className="flex-1 pt-24 md:pt-28 pb-24">
        {/* Editorial Hero */}
        <section className="border-b border-slate-200/80 bg-gradient-to-b from-slate-50/90 via-slate-50/40 to-white">
          <div className="max-w-6xl mx-auto px-6 md:px-10 pt-8 pb-12 md:pt-12 md:pb-14">
            <div className="max-w-3xl space-y-4">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-50 border border-red-200/70">
                <span className="text-[11px] font-headline font-bold uppercase tracking-[0.14em] text-[#e4322a]">
                  Câu hỏi thường gặp · Prestige Planner
                </span>
              </div>

              <h1 className="text-3xl md:text-5xl font-headline font-black text-slate-900 tracking-tight leading-[1.15]">
                Trung tâm giải đáp thắc mắc
              </h1>

              <p className="text-base md:text-lg text-slate-600 font-body leading-relaxed">
                Tổng hợp hướng dẫn chi tiết, dễ hiểu cho từng bước sử dụng Prestige Planner — từ tìm kiếm sự kiện, đặt vé điện tử QR, thanh toán PayOS/VietQR cho đến tạo sự kiện bằng Trợ lý AI, thuê đối tác trên Chợ dịch vụ và quản lý tài chính trên cả Web lẫn Mobile.
              </p>

              {/* Search + Quick Keywords */}
              <div className="pt-3 space-y-3 max-w-2xl">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm nhanh theo từ khóa (vd: mua vé, mã QR, VietQR, AI, rút tiền...)"
                    className="w-full rounded-[10px] border border-slate-200 bg-white pl-10 pr-10 py-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#e4322a] focus:ring-2 focus:ring-red-100 transition-all"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Xóa từ khóa tìm kiếm"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-400 font-medium">Tìm nhanh:</span>
                  {quickKeywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => {
                        setSelectedCategory('Tất cả');
                        setSearchQuery(kw);
                      }}
                      className="px-2.5 py-1 rounded-[6px] bg-white border border-slate-200/90 text-slate-600 hover:border-[#e4322a] hover:text-[#e4322a] transition-colors cursor-pointer"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 3-Column Editorial Role Strip */}
            <div className="border-t border-slate-200/90 pt-8 mt-10 grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-0 md:divide-x md:divide-slate-200">
              {roleGuides.map((guide) => (
                <button
                  key={guide.title}
                  type="button"
                  onClick={() => handleRoleCardClick(guide.category)}
                  className="text-left md:px-7 first:md:pl-0 last:md:pr-0 space-y-2 group cursor-pointer"
                >
                  <p className="text-xs md:text-sm font-headline font-bold uppercase tracking-[0.12em] text-[#e4322a]">
                    {guide.tag}
                  </p>
                  <h2 className="text-lg md:text-xl font-headline font-bold text-slate-900 group-hover:text-[#e4322a] transition-colors leading-snug">
                    {guide.title}
                  </h2>
                  <p className="text-[15px] md:text-base text-slate-600 font-body leading-relaxed">
                    {guide.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Category Tabs & Grouped Editorial FAQ */}
        <section id="faq-content" className="max-w-6xl mx-auto px-6 md:px-10 pt-10 md:pt-12">
          {/* Horizontal Underline Tabs */}
          <div className="border-b border-slate-200">
            <nav
              className="flex flex-wrap items-center gap-x-6 md:gap-x-8 gap-y-2"
              aria-label="Danh mục câu hỏi thường gặp"
            >
              {allCategories.map((category) => {
                const isActive = selectedCategory === category;
                const count = getCategoryCount(category);
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => handleSelectCategory(category)}
                    className={`pb-3.5 text-sm font-medium border-b-2 -mb-[1px] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'border-[#e4322a] text-[#e4322a]'
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <span>{category}</span>
                    <span
                      className={`text-xs tabular-nums ${
                        isActive ? 'text-[#e4322a]/80' : 'text-slate-400'
                      }`}
                    >
                      ({count})
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          {query && (
            <div className="flex items-center justify-between pt-6">
              <p className="text-sm text-slate-500">
                Tìm thấy <strong className="text-slate-900">{visibleCount}</strong> câu hỏi cho từ khóa{' '}
                <strong className="text-slate-900">“{searchQuery}”</strong>
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('Tất cả');
                }}
                className="text-xs font-semibold text-[#e4322a] hover:underline cursor-pointer"
              >
                Xóa tìm kiếm
              </button>
            </div>
          )}

          {/* Grouped 12-Col Editorial Sections */}
          {filteredGroups.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <p className="text-lg font-headline font-bold text-slate-900">
                Không tìm thấy câu hỏi phù hợp
              </p>
              <p className="text-sm text-slate-500 font-body">
                Hãy thử tìm với từ khóa ngắn hơn hoặc xem toàn bộ câu hỏi theo từng nhóm.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('Tất cả');
                }}
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-[10px] bg-[#e4322a] hover:bg-[#cc2d26] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                Xem tất cả {totalQuestions} câu hỏi
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredGroups.map((group) => (
                <div
                  key={group.category}
                  className="py-12 first:pt-10 last:pb-0 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
                >
                  {/* Left Group Heading */}
                  <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-2.5">
                    <p className="text-lg md:text-xl font-headline font-bold tracking-widest text-slate-400">
                      {group.num}
                    </p>
                    <h2 className="text-2xl font-headline font-bold text-slate-900 leading-snug">
                      {group.category}
                    </h2>
                    <p className="text-sm text-slate-600 font-body leading-relaxed">
                      {group.description}
                    </p>
                  </div>

                  {/* Right Editorial Accordion */}
                  <div className="lg:col-span-8 divide-y divide-slate-200 border-t lg:border-t-0 border-slate-200">
                    {group.items.map((item) => {
                      const isOpen = openId === item.id;
                      return (
                        <article key={item.id} className="py-6 first:pt-0 last:pb-0">
                          <button
                            type="button"
                            onClick={() => setOpenId(isOpen ? null : item.id)}
                            aria-expanded={isOpen}
                            className="w-full flex items-start justify-between gap-4 text-left cursor-pointer group"
                          >
                            <h3
                              className={`text-base md:text-lg font-headline font-bold leading-snug transition-colors ${
                                isOpen
                                  ? 'text-[#e4322a]'
                                  : 'text-slate-900 group-hover:text-[#e4322a]'
                              }`}
                            >
                              {item.question}
                            </h3>
                            <ChevronDown
                              className={`w-5 h-5 shrink-0 mt-1 transition-transform duration-200 ${
                                isOpen
                                  ? 'rotate-180 text-[#e4322a]'
                                  : 'text-slate-400 group-hover:text-slate-700'
                              }`}
                            />
                          </button>

                          {isOpen && (
                            <div className="mt-4 space-y-4 pr-0 md:pr-8">
                              <p className="text-[15px] text-slate-700 leading-relaxed font-body">
                                {item.summary}
                              </p>
                              <ul className="space-y-2.5">
                                {item.details.map((detail) => (
                                  <li
                                    key={detail}
                                    className="flex items-start gap-2.5 text-[15px] text-slate-600 leading-relaxed font-body"
                                  >
                                    <ChevronRight className="w-4 h-4 text-[#e4322a] shrink-0 mt-1" />
                                    <span>{detail}</span>
                                  </li>
                                ))}
                              </ul>
                              {item.tip && (
                                <p className="text-sm text-slate-500 font-body leading-relaxed border-l-2 border-[#e4322a] pl-3.5 py-0.5">
                                  <strong className="text-slate-800 font-semibold">Lưu ý: </strong>
                                  {item.tip}
                                </p>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <LandingFooter />
    </div>
  );
};

export default FaqPage;
