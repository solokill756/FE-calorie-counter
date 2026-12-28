# Đánh giá lại tính năng cốt lõi

**Trạng thái: chủ app đã duyệt ngày 27/12/2026. Chưa có gì được thay đổi trong code.** Kế hoạch làm: `../plans/2026-12-27-core-features.md`.

> **Chủ app đổi hướng ngày 27/12/2026:** app đi theo hướng **tư vấn sức khoẻ**. Quét nhãn và nhật ký là nguồn dữ liệu, lời khuyên của AI là giá trị chính. Vì vậy ba dòng dưới đây không còn đúng: "Gợi ý AI ở Dashboard" (không thay bằng luật mà làm lại), "Kho kiến thức AI" (không cất), và kết luận "Không" cho hướng B. Xem `2026-12-27-ai-advice-design.md`. Các phần còn lại giữ nguyên. Hai lựa chọn "bệnh thận" và "tuyến giáp" được giữ kèm câu "hãy hỏi bác sĩ", vì phần tư vấn dựa vào đó để không đưa lời khuyên cho những người này.

Ký hiệu: **[C]** đã đọc trong code, **[N]** theo nguồn ngoài, **[Đ]** là nhận định của tôi. "Đủ luồng" nghĩa là code nối đủ; tôi không chạy app và không có số liệu người dùng.

## 1. Đề xuất

**Biến app thành trợ lý đi chợ và ăn uống ở Nhật: quét nhãn → hiểu bằng tiếng mình → ghi trong vài giây → biết hôm nay còn ăn được gì.**

Lý do:

- Asken đã có mã vạch, ảnh món ăn và lời khuyên hằng ngày, nhưng trang App Store chỉ ghi tiếng Nhật [N1]. Chỗ còn trống là đọc nhãn Nhật bằng tiếng Việt, kèm dị ứng và muối [Đ].
- Công thức AI và kho kiến thức AI chiếm khoảng một phần ba code backend tôi đếm được (9.500/26.000 dòng, không tính test) [C], nhưng không giúp gì trong konbini [Đ].
- App đang dùng nhiều ngưỡng dinh dưỡng của Mỹ [C], không hợp với người ở Nhật.

**App không nên trở thành:** công cụ chẩn đoán bệnh, mạng xã hội, app tập luyện, hay nơi nhắc nhở và chấm điểm người dùng.

## 2. Giữ, gọn lại, gộp, tạm cất, bỏ

"Tạm cất" là ẩn khỏi app điện thoại, giữ code và dữ liệu. Web dùng chung nhiều API nên chưa xoá API nào.

| Tính năng | Hiện trạng [C] | Quyết định [Đ] |
|---|---|---|
| Quét nhãn, mã vạch | Đang làm | **Giữ, cốt lõi** |
| Nhật ký ăn | Đủ luồng; chỉ xoá, không sửa được món đã ghi | **Giữ, cốt lõi** |
| Tổng kết trong ngày | Đủ luồng; muối hiện bằng mg natri | **Giữ, cốt lõi** |
| Tìm món, thư viện | Chỉ khớp đúng chữ trong tên | **Giữ, cốt lõi** |
| Dị ứng, cơ thể, mục tiêu | Có; dị ứng chưa được kiểm tra khi ghi món | **Giữ, cốt lõi** |
| Onboarding | 9 bước, 8 mục tiêu | **Gọn lại**: 4–5 bước, 3–4 mục tiêu |
| Chi tiết dinh dưỡng, CSV | 23 chất | **Gọn lại**: vài chất chính, còn lại ẩn sau một nút |
| Cân nặng | Đủ luồng, tự tính lại mục tiêu | **Gọn lại**: một ô nhập, một biểu đồ |
| Ghi nhanh calo | Không có tên món, không có muối | **Gọn lại**: thêm hai ô đó |
| Nhắc ghi bữa | Mỗi ngày lúc 0:00, không tắt được trong app | **Gọn lại**: một giờ tự chọn, mặc định tắt |
| Đăng nhập, tài khoản | Quên mật khẩu không gửi được mã | **Giữ**, sửa trước khi phát hành |
| Dashboard và Diary | Hai tab gần trùng nhau | **Gộp** thành "Hôm nay" |
| My Meals, My Foods | Hai tab; tạo món có 23 ô chất | **Gộp** thành "Món của tôi" |
| Goal và Health profile | Hai màn hình | **Gộp** vào Hồ sơ |
| Nước | Đủ luồng | **Gộp**: một nút trong "Hôm nay" |
| Tiến trình | Điểm và chuỗi ngày tính lệch | **Gộp** thành tổng kết tuần |
| Gợi ý AI ở Dashboard | Tiếng Anh, gọi AI lại sau mỗi lần ghi món | **Gộp**: một câu gợi ý theo luật, không gọi AI |
| Công thức AI, ảnh nguyên liệu, pantry, thực đơn ngày | Đủ luồng, kết quả tiếng Anh | **Tạm cất** tới giai đoạn nấu ăn |
| Kho kiến thức AI (RAG) | Chỉ phục vụ các mục AI ở trên | **Tạm cất** kho tài liệu; **giữ bộ tìm theo nghĩa** để tìm món (chủ app đã chọn, xem mục 3) |
| Tập luyện | Nhập tay, không nối app sức khoẻ | **Tạm cất** |
| Bộ lọc theo chất | Mới, chưa commit | **Tạm cất** tới khi thư viện đủ lớn |
| Hộp thông báo | Chỉ nhận tin khi admin đổi luật bệnh | **Bỏ** |
| Tab cộng đồng | App chỉ lưu riêng tư, không có nút chia sẻ | **Bỏ** |
| Thực đơn tự tạo lúc nửa đêm | Chạy bất kể công tắc trong app | **Bỏ** |
| Điểm "adherence", câu hỏi "bao lâu lên thực đơn một lần" | Xem mục 3 | **Bỏ** |

### Mất gì khi tạm cất hoặc bỏ

- **Công thức, pantry:** mất gợi ý nấu từ đồ có sẵn. Phần chia calo theo bữa cũng ẩn theo. Công thức đã lưu vẫn còn.
- **RAG:** chỉ cất được sau khi thay gợi ý AI ở Dashboard. Trang quản trị tài liệu mất tác dụng. Bộ tìm theo nghĩa vẫn giữ lại cho thư viện món.
- **Tập luyện:** calo vận động không còn được cộng lại vào phần còn được ăn. Vì thế mức vận động trong hồ sơ phải sửa được.
- **Hộp thông báo, cộng đồng:** không còn tin báo khi admin đổi ngưỡng; web cũng phải ẩn lựa chọn chia sẻ công thức.

## 3. Hướng cải thiện phần giữ lại

Cỡ việc: N = nhỏ, V = vừa, L = lớn.

| Phần | Điểm yếu chính [C] | Hướng cải thiện | Cố ý không làm | Cỡ |
|---|---|---|---|---|
| Nhật ký | Luôn mở vào bữa sáng (`add.tsx:26`); không sửa được (`diary.tsx:87`); "gần đây" chỉ có 5 món | Chọn bữa theo giờ; sửa lượng và bữa; "ăn lại" và chép hôm qua | Không bắt bấm "hoàn thành ngày" | V |
| Hôm nay | Cảnh báo "thiếu" hiện ngay từ sáng (`dashboard-alert.service.ts:210`) | Bốn số: năng lượng, đạm–béo–đường bột, muối (g), phần còn lại | Không chấm điểm, không cảnh báo chất nhãn không ghi | V |
| Ngưỡng | Natri 2.300 mg ở server, 2.000 mg dự phòng ở app; kali 4.700 mg của Mỹ | Một bộ ngưỡng Nhật dùng chung | Không tự đặt ngưỡng điều trị | N–V |
| Tìm món | Không hiểu món thiếu dấu hay tên gọi khác, xếp theo id (`food.controller.ts:169`) | Tên Việt, Nhật, Anh; món hay dùng lên đầu; tìm theo nghĩa khi không khớp tên | Không chạy đua số lượng món | L |
| Hồ sơ | Mức vận động và cân nặng mục tiêu không sửa được sau onboarding | Cho sửa cả hai; cho tự đặt calo (hiện ghi cân nặng sẽ tính đè) | Không hỏi điều không làm đổi kết quả | N–V |
| Dị ứng | Chỉ kiểm tra ở công thức, theo tên món | Dùng kết quả quét nhãn khi ghi lại món | Không bao giờ nói "an toàn" | N, sau quét nhãn |
| Tuần này | Ngày không ghi gì vẫn được 20 điểm; chuỗi ngày chỉ tính ngày bấm "hoàn thành" | Trung bình muối, năng lượng, số ngày có ghi | Không phạt ngày nghỉ | N |
| Tài khoản | Không có dịch vụ gửi email (`auth.service.ts:541`) | Gửi email đặt lại mật khẩu; xoá dữ liệu thật | Không thêm cách đăng nhập mới | V |

### Ba việc đáng làm nhất

**1. Dùng ngưỡng Nhật và hiện muối bằng gam.** Mục tiêu của Nhật là dưới 7,5 g/ngày cho nam, dưới 6,5 g cho nữ, dưới 6 g cho người đang điều trị tăng huyết áp; mức ăn trung bình là 9,8 g [N2]. App đang giới hạn tương đương 5,8 g, riêng tăng huyết áp chỉ 3,8 g. Một bát kake udon đã khoảng 5,6 g [N2], nên cảnh báo sẽ hiện gần như mỗi ngày và dễ bị bỏ qua [Đ]. Mức kali của Nhật là 3.000 mg cho nam, 2.600 mg cho nữ [N3].

**2. Làm cho việc ghi lại món quen thật nhanh.** Quét nhãn giúp lần đầu; ghi lại nhanh mới giữ người dùng [Đ]. Món đã quét phải nằm ngay trong "ăn lại".

**3. Phủ được bữa không có nhãn.** Quy định ghi nhãn dinh dưỡng áp dụng cho thực phẩm đóng gói, không áp dụng cho quán ăn [N4]. Căng tin, gyudon và cơm nhà vì thế vẫn trống. Nên bắt đầu từ bảng thành phần thực phẩm của Bộ Giáo dục Nhật (MEXT), được dùng tự do nếu ghi nguồn [N5]. Tên tiếng Việt và món quán phải bổ sung riêng.

### Dùng lại RAG cho tìm món

**Đã chọn ngày 27/12/2026: dùng cho tìm món trước; giải thích nhãn và tổng kết tuần để sau.**

- **Cách làm:** tìm theo tên và tên gọi khác trước, chỉ khi không thấy mới tìm theo nghĩa. Nhờ vậy gõ "cơm nắm" vẫn có thể ra `おにぎり`. Phần này dùng lại model `bge-m3` và chỗ lưu vector đang có [C], không cần kho tài liệu.
- **Phải giữ:** không hiện món quét riêng của người khác. Nếu model tắt hoặc quá chậm, vẫn trả kết quả theo tên.
- **Phải sửa cho tiếng Nhật:** phần tìm từ khoá đang tách từ bằng dấu cách (`retrieval.utils.ts:27`) nên không dùng được cho tiếng Nhật [C].
- **Không dùng RAG cho:** kết luận dị ứng, số dinh dưỡng, ngưỡng và phần còn được ăn.
- **Phải thử trước:** một bộ câu tìm tiếng Việt, Nhật, Anh, so kết quả với cách chỉ tìm theo tên. Không tốt hơn rõ thì không dùng.
- **Để sau:** giải thích chữ trên nhãn (bắt đầu bằng bảng thuật ngữ cố định, RAG chỉ cho từ ngoài bảng) và một lời khuyên có nguồn trong tổng kết tuần. Cả hai cần tài liệu Nhật; hiện tài liệu chỉ được nhận là tiếng Việt hoặc tiếng Anh (`text-normalize.ts:33`) [C].

### Hai chỗ cần nói thật với người dùng

- **Bệnh thận và tuyến giáp** chọn được nhưng không có luật nào đi kèm [C]. Nên bỏ hai lựa chọn này, hoặc ghi rõ "hãy hỏi bác sĩ".
- **Xoá tài khoản** ghi là xoá vĩnh viễn, nhưng hàm xoá chỉ ẩn danh và khoá tài khoản. Nó không xoá nhật ký, cân nặng hay bệnh đã khai [C].

## 4. Các hướng sản phẩm đã cân nhắc

| Hướng | Được | Mất | Kết luận |
|---|---|---|---|
| **A. Trợ lý đi chợ và ăn uống** | Khác biệt rõ, dùng hằng ngày, ít tốn AI | Bữa ăn quán còn yếu cho tới khi có thư viện | **Chọn** |
| **B. Huấn luyện viên sức khoẻ** (bệnh, lời khuyên AI) | Tận dụng RAG, giá trị cao với người có bệnh | Rủi ro y tế, cần chuyên gia duyệt, tốn AI | Không, chỉ giữ ngưỡng chung |
| **C. Trợ lý nấu ăn** (pantry, công thức, thực đơn) | Tận dụng nhiều code nhất, hợp người tự nấu | Cần dữ liệu nguyên liệu Nhật chưa có; nhập pantry mất công | Để sau, xây trên A |

## 5. Thứ tự sau khi quét nhãn xong

Tôi đồng ý với thứ tự đã chốt, chỉ đề nghị **chèn một bước dọn dẹp trước khi dịch** để khỏi dịch những màn hình sắp ẩn.

1. **Dọn và sửa số (N–V):** ẩn phần tạm cất, tắt thực đơn nửa đêm, sửa giờ nhắc và bữa mặc định, dùng ngưỡng Nhật, hiện muối bằng gam.
2. **Dịch phần còn lại (V):** làm "Hôm nay" và "ăn lại" cùng lúc.
3. **Thư viện nhiều thứ tiếng (L):** nguyên liệu cơ bản của MEXT và một nhóm nhỏ món quán, món Việt; thêm tìm theo nghĩa bằng bộ tìm của RAG.
4. **Ảnh món ăn (L)**, rồi **nấu ăn (L):** lúc này mới mở lại công thức và pantry.

Email đặt lại mật khẩu và xoá dữ liệu thật phải xong **trước khi mời người ngoài dùng**.

### Ảnh hưởng tới phần quét nhãn đang làm

Không cần thiết kế lại. Có bốn điểm nhỏ:

- **Ngưỡng muối:** Task 11 so với ngưỡng cũ nên sẽ báo vượt quá thường xuyên. Nên đổi ngưỡng trước khi thử.
- **Chất thiếu trên nhãn:** được lưu là 0 trong `Food`, nên Dashboard sẽ báo "thiếu" kali và chất xơ. Nên tắt hai cảnh báo này.
- **Bữa mặc định:** Task 12 vốn phải sửa `add.tsx` và `search.tsx`, nên sửa luôn lỗi này.
- **Task 15 (công thức dùng dữ liệu nhãn):** hoãn được nếu công thức đã ẩn và thực đơn nửa đêm đã tắt. Nếu không thì phải giữ, vì đây là phần kiểm tra dị ứng.

## 6. Câu hỏi cho chủ app

1. **Có đồng ý ẩn công thức AI, pantry và tập luyện khỏi app điện thoại không?** Nó quyết định số màn hình phải dịch và bảo trì. *Gợi ý: có, chỉ ẩn, không xoá.*
2. **Khi nào người ngoài bắt đầu dùng, và họ là ai?** Nó quyết định hạn làm email mật khẩu và xoá dữ liệu. *Gợi ý: thử với 5–10 người Việt ở Nhật sau bước dịch.*
3. **App chỉ đưa ngưỡng chung, hay hướng dẫn theo bệnh?** Hướng dẫn bệnh cần chuyên gia duyệt. *Gợi ý: chỉ ngưỡng chung, bỏ thận và tuyến giáp.*

## 7. Chưa kiểm chứng được

- App và AI chạy thật ra sao; database thật đã có luật bệnh và bao nhiêu món; thực đơn nửa đêm có đang bật trên server không.
- Thói quen ăn của người Việt ở Nhật: không tìm thấy khảo sát phù hợp.
- N3 và N4 mới đọc qua tóm tắt tìm kiếm. Ngưỡng sức khoẻ cần người có chuyên môn xem lại.

## Nguồn

- N1: [Asken trên App Store](https://apps.apple.com/jp/app/id687287242)
- N2: [Bộ Nông nghiệp Nhật, về muối](https://www.maff.go.jp/j/syokuiku/minna_navi/topics/topics5_04.html)
- N3: [Tyojyu, về kali](https://www.tyojyu.or.jp/net/kenkou-tyoju/eiyouso/mineral-k.html)
- N4: [Quận Setagaya, sổ tay nhãn dinh dưỡng](https://www.city.setagaya.lg.jp/documents/3194/eiyouseibun_handbook_r710.pdf)
- N5: [MEXT, bảng thành phần thực phẩm](https://www.mext.go.jp/a_menu/syokuhinseibun/)
- Trong code: `mobile-rn/src/app/`, `mobile-rn/src/features/`; `nutrition-coach-server/src/` (`nutrition/nutrition-calculator.service.ts:338,365`, `nutrition/condition-nutrient-rule-seed.ts:5`, `progress/progress.service.ts:46-56`, `recipe-builder/fridge-meal-planner.service.ts:374`, `dashboard/dashboard-ai.service.ts:88`, `auth/auth.service.ts:508-541`, `admin/condition-rules/admin-condition-rules.service.ts:233`); `mobile-rn/src/features/notifications/reminders.ts:5`.
