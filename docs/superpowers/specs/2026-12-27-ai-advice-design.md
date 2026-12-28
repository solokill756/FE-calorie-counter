# AI tư vấn ăn uống từ số liệu trong app

**Trạng thái: chủ app đã duyệt ngày 27/12/2026. Chưa có code.**

Ký hiệu: **[Chủ app]** là điều chủ app đã nói. **[Đề xuất]** là lựa chọn của người viết, có thể đổi. **[Cần kiểm chứng]** là số liệu hoặc quy định phải đọc lại nguồn gốc trước khi viết code.

## 1. Mục đích

- **[Chủ app]** App đi theo hướng tư vấn sức khoẻ cho người Việt và người Nhật sống ở Nhật.
- **[Chủ app]** AI đưa ra lời khuyên dựa trên các số liệu sẵn có trong app.
- **[Chủ app]** Bắt đầu bằng nhận xét và gợi ý từ nhật ký và nhãn đã quét. Chưa làm khung chat.

Người dùng mở app và thấy **một lời khuyên nói đúng chuyện của mình**: đang có gì đáng chú ý, vì món nào, hôm nay thử làm gì.

```
┌──────────────────────────────────────────┐
│ ✦ Muối đang cao                          │
│ 3 ngày có ghi gần đây, bạn ăn ít nhất    │
│ 11 g muối mỗi ngày. Mức nên dưới 7,5 g.  │
│ Nhiều nhất là mì ly.                     │
│                                          │
│ Thử hôm nay: vẫn ăn mì, nhưng để lại     │
│ nước dùng.                               │
│                                          │
│ [Vì sao?]        [Hữu ích] [Không hợp]   │
└──────────────────────────────────────────┘

"Vì sao?" mở ra:
  Mì ly 5,2 g · Cơm nắm cá hồi 1,1 g · …
  Các món có số muối chiếm 85% năng lượng đã ghi
  Nguồn mức khuyên: Bộ Y tế Nhật, 2025
  AI viết lời khuyên này. Không thay cho bác sĩ.
```

### Không nhằm tới

- Không chẩn đoán, không nói về thuốc, liều dùng hay cách chữa bệnh.
- Không khung chat, không thông báo đẩy, không chấm điểm người dùng.
- Không kết luận ai đó **thiếu** chất.

### Coi như thất bại nếu

- AI nêu một con số không có trong app.
- AI gợi ý món có chất người dùng đã khai dị ứng.
- Người dùng tưởng "app không nhắc" nghĩa là "mình ổn".
- Ngày nào cũng một câu giống nhau.

## 2. Các cách đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| Luật chọn điều cần nói, AI chỉ diễn đạt | Dễ kiểm soát | AI không thật sự tư vấn |
| Chỉ dùng luật và câu soạn sẵn | Rẻ, ổn định | Lặp lại, không giống người tư vấn |
| AI đọc thẳng nhật ký và tự nhận xét | Linh hoạt | Có thể tính sai, bịa số |
| **App tính số, AI tư vấn, app kiểm lại** | AI tự chọn chủ đề và lời khuyên; số luôn đúng | Phải viết bước kiểm tra |

Cách cuối được chọn theo lời chủ app: *"AI đưa ra lời khuyên dựa theo các số liệu sẵn có trong app"*. AI là bên tư vấn; app chịu trách nhiệm về con số và các giới hạn an toàn.

## 3. Cách hoạt động

```
Nhật ký, nhãn, cân nặng, nước, hồ sơ
        │  app tính
        ▼
Bảng số liệu {F1}, {F2}… và món đã ghi {M1}, {M2}…
        │
        ▼
AI chọn chủ đề và viết lời khuyên, chỉ dùng mã cho số và món
        │  app kiểm tra, rồi điền số và tên món vào chỗ có mã
        ▼
Đạt → hiện      Không đạt hoặc quá lâu → câu soạn sẵn
```

### 3.1. Bảng số liệu app tính cho AI

| Số liệu | Cách tính |
|---|---|
| Muối, chất béo bão hoà | Trung bình mỗi ngày trên các **ngày đủ dữ liệu** trong 7 ngày gần nhất; ba món góp nhiều nhất |
| Năng lượng | Như trên, so với mục tiêu của người dùng |
| Hôm nay | Muối, năng lượng đã ghi và phần năng lượng còn lại |
| Món hay ăn | Năm món ghi nhiều nhất trong 14 ngày |
| Cân nặng | Lần đầu và lần cuối trong 28 ngày, khi có ít nhất hai lần cách nhau 7 ngày |
| Nước | Chỉ khi người dùng có ghi nước trong 7 ngày gần nhất |

Kèm theo: mục tiêu, nhóm dị ứng, nhóm tuổi (18–29, 30–49, 50–64, 65–74, 75+), giới tính, chủ đề và hành động của 7 ngày trước, các lời khuyên bị chấm "Không hợp".

**Không gửi "chế độ ăn":** ô `dietType` hiện lưu tần suất lên thực đơn (`onboarding.service.ts:179`), không phải ăn chay hay ăn kiêng.

**Ngày đủ dữ liệu [Đề xuất]:** có ít nhất hai món và năng lượng đã ghi từ nửa mục tiêu trở lên. Không dựa vào tên bữa, vì app luôn mở sẵn "bữa sáng" (`add.tsx:26`) nên nhiều người ghi cả ngày vào một bữa. Chưa có 3 ngày như vậy thì không gọi AI, và thẻ ghi "Ghi thêm N ngày để có lời khuyên đầu tiên."

### 3.2. Món thiếu số liệu

Nhật ký ghi `0` khi món không có số (`log-food.service.ts:263-297`). Không sửa cách ghi; khi tính cho lời khuyên:

- Một chất **có số** nếu lượng đã ghi lớn hơn 0, hoặc nhãn ghi rõ chất đó **và** nhãn chưa đổi kể từ lúc ghi món.
- Bữa ăn đã lưu gồm nhiều món: vẫn cộng vào tổng, nhưng coi là **chưa đủ số** vì có thể thiếu ở một món bên trong.
- Còn lại là **không rõ**. Tổng luôn là mức tối thiểu và luôn viết "ít nhất".
- Độ phủ tính theo **năng lượng** của các món có số, không theo số món, để nước lọc và trà không làm sai.
- Chỉ nói **vượt mức**. Chưa vượt thì app và AI ghi là "chưa đủ dữ liệu để kết luận", không ghi là "tốt" hay "đạt".

Chất béo bão hoà không phải mục bắt buộc trên nhãn Nhật, nên chủ đề này sẽ ít xuất hiện hơn muối.

### 3.3. AI trả về gì

- `topic`: `salt`, `saturated_fat`, `energy`, `weight`, `water` hoặc `habit`
- `title`: tối đa 40 ký tự
- `observation`: một hoặc hai câu, ví dụ `Bạn ăn ít nhất {F1}. Nhiều nhất là {M1}.`
- `action`: **một** việc làm được ngay hôm nay
- `factIds`, `foodIds`: các mã đã dùng; `sourceIds`: đoạn tài liệu đã dùng, có thể trống

Mỗi mã số liệu được điền thành **cả cụm**, ví dụ `{F1}` → "11 g muối mỗi ngày". Nhờ vậy dùng nhầm mã năng lượng cho muối sẽ không tạo ra con số sai chất.

AI tự chọn chủ đề đáng nói nhất trong các chủ đề được phép, kể cả khi không có gì vượt mức. AI chỉ được nhắc **món người dùng đã ghi** (bằng mã), cách ăn các món đó, và vài nhóm chung như rau hay nước lọc. AI không giới thiệu món mới **[Đề xuất]**: app chưa biết ai ăn chay, và chưa kiểm được dị ứng của món lạ.

### 3.4. App kiểm tra trước khi hiện

Sai một điều thì bỏ cả câu trả lời và dùng câu soạn sẵn. Không gọi AI lại.

1. Đúng cấu trúc, độ dài, ngôn ngữ; chủ đề được phép với người này; số liệu thuộc đúng chủ đề.
2. Mọi mã đều có thật. Ngoài mã không có chữ số nào, kể cả chữ số toàn chiều rộng và số Hán đứng trước đơn vị (`十一グラム`), không có "gấp đôi", "một nửa" và cách nói tương tự.
3. **Dị ứng:** món được nhắc bằng mã phải qua bước kiểm tra dị ứng của nhãn; phần chữ còn lại không chứa từ thuộc nhóm dị ứng.
4. Không nói về thuốc, liều, chẩn đoán, chữa bệnh; không nói người dùng **thiếu** chất; không trấn an kiểu "bạn đang ăn tốt".
5. Không khuyên nhịn ăn hoặc bỏ bữa.

**Danh sách từ dị ứng phải viết riêng cho lời khuyên.** Hai bộ dò có sẵn không dùng thẳng được: bộ tiếng Nhật viết cho bảng thành phần nên bỏ sót `うどん`, `パン`, `ラーメン`, và báo nhầm `いかがですか` thành mực; bộ tiếng Việt bỏ sót "hải sản", báo nhầm "cá nhân" thành cá. Danh sách mới gồm cả tên món thường gặp ở ba thứ tiếng. Nghi ngờ thì coi là có dị ứng.

**Dị ứng ngoài 9 nhóm có sẵn trong app** (người dùng tự gõ, ví dụ "dâu tây"): app không kiểm chắc được, nên người đó chỉ nhận câu soạn sẵn, không nhận lời khuyên AI.

Danh sách từ không bắt được mọi cách nói. Vì vậy còn có lời dặn cố định cho AI, phần chạy thử ở mục 6, nút "Không hợp", và dòng "Luôn kiểm tra nhãn nếu bạn bị dị ứng" trong thẻ của người có khai dị ứng.

**Câu soạn sẵn** dùng cùng bảng số liệu. Mỗi chủ đề có ít nhất ba hành động cho mỗi thứ tiếng, không lặp lại trong 7 ngày; ba ngày liền cùng chủ đề thì chuyển sang chủ đề khác nếu có. Món được nhắc cũng phải qua kiểm tra dị ứng.

### 3.5. Ai không nhận lời khuyên từ AI

| Người dùng | App làm gì |
|---|---|
| Không khai bệnh | Đủ chủ đề |
| **Chỉ** khai tăng huyết áp, bệnh tim hoặc mỡ máu cao | Có lời khuyên AI, chỉ về muối, chất béo bão hoà và thói quen |
| Khai bất kỳ bệnh nào khác: tiểu đường, bệnh thận, tuyến giáp, hoặc tên bệnh app không nhận ra | Chỉ hiện số liệu, không so với mức chung, kèm câu "Hãy hỏi bác sĩ hoặc chuyên gia dinh dưỡng về mức phù hợp với bạn" |
| Dưới 18 tuổi, hoặc chưa khai tuổi | Chỉ hiện số liệu |
| BMI dưới 18,5 | Bỏ chủ đề năng lượng và cân nặng; thêm bước chặn lời khuyên ăn ít đi |

**[Đề xuất]** Lý do: khuyên tăng kali có thể hại người bệnh thận; khuyên giảm tinh bột hay giảm bữa có thể nguy hiểm với người tiểu đường đang dùng thuốc. App không biết giai đoạn bệnh, thuốc hay thai kỳ. API nhận tên bệnh tự do (`update-health-profile.dto.ts:12`), nên luật là "chỉ cho phép những bệnh đã biết", không phải "chặn những bệnh đã biết". Mở rộng nhóm này chỉ sau khi có người có chuyên môn duyệt.

**Gợi ý AI cũ (`today/suggestion`) phải theo cùng luật.** Bản web vẫn dùng nó, và nó đang gửi tuổi, cân nặng, dị ứng, bệnh cho AI mà không hỏi. Người chưa đồng ý hoặc thuộc nhóm không nhận lời khuyên AI sẽ chỉ nhận câu soạn sẵn ở đó. Web chưa có chỗ hỏi đồng ý, nên người chỉ dùng web sẽ không còn gợi ý AI **[Đề xuất]**.

### 3.6. Mức khuyên theo Nhật

| Chất | Đang dùng | Đổi thành |
|---|---|---|
| Muối, mức chung | 5,8 g (2.300 mg natri); app điện thoại dự phòng 2.000 mg (`warnings.ts:26`) | Nam dưới 7,5 g, nữ dưới 6,5 g; chưa khai giới tính dùng 6,5 g |
| Muối, tăng huyết áp | 3,8 g (1.500 mg natri, theo Mỹ) | Dưới 6 g |
| Chất béo bão hoà, bệnh tim và mỡ máu | 6% năng lượng (theo Mỹ) | **Giữ nguyên** |
| Chất béo bão hoà, mức chung | Theo code hiện có | Chuẩn Nhật 2025 **[Cần kiểm chứng]** |

- Số muối lấy từ [Bộ Nông nghiệp Nhật](https://www.maff.go.jp/j/syokuiku/minna_navi/topics/topics5_04.html), dẫn chuẩn 2025. Đối chiếu bản gốc của Bộ Y tế trước khi viết code **[Cần kiểm chứng]**.
- **Đổi muối làm nới mức cảnh báo cho người tăng huyết áp từ 3,8 g lên 6 g.** Lý do là theo khuyến nghị của Nhật cho người đang điều trị; cần người có chuyên môn xác nhận.
- Ngưỡng lưu theo từng người, nên cần cập nhật các dòng do hệ thống tạo. Ngưỡng người dùng tự đặt giữ nguyên. Khi có cả hai thì luật theo bệnh vẫn thắng, như code hiện nay.
- Dashboard, web và cảnh báo khi ghi món dùng chung bộ ngưỡng này.

### 3.7. Dùng RAG ở đâu

RAG tìm **cách làm** (ví dụ các cách giảm muối khi ăn mì), không cung cấp con số hay ngưỡng. App tìm tối đa ba đoạn theo số liệu nổi bật, đưa cho AI, và hiện tên nguồn khi AI có dùng. Không tìm được hoặc quá lâu thì AI chỉ dựa vào số liệu.

Cần thêm tài liệu dinh dưỡng của Nhật vào kho. Phần nhận ngôn ngữ của kho mới biết tiếng Việt và tiếng Anh (`text-normalize.ts:33`), nên bản đầu dùng **tóm tắt tiếng Việt hoặc tiếng Anh** của tài liệu Nhật, có link về bản gốc **[Đề xuất]**.

### 3.8. Khi nào gọi AI

- Mở "Hôm nay": app hiện ngay lời khuyên đã lưu, hoặc câu soạn sẵn. Nếu cần lời khuyên mới, app gọi riêng một yêu cầu tạo, chờ tối đa 20 giây, rồi thay nội dung thẻ. Không tạo sẵn ban đêm.
- Ghi thêm món thì **không** gọi lại ngay như hiện nay. Chỉ tạo mới khi nhật ký đã đổi và lời khuyên cũ quá 3 giờ; tối đa 3 lần gọi AI một ngày, tính cả lần hỏng.
- Đổi ngôn ngữ giữa ngày: tạo bản mới nếu còn lượt, hết lượt thì dùng câu soạn sẵn bằng ngôn ngữ mới.
- Lời khuyên lưu trong database, để khởi động lại không mất và để tránh lặp.

Chọn ngôn ngữ dùng chung với phần quét nhãn (Task 8 của kế hoạch đó).

### 3.9. Quyền riêng tư

- Lần đầu, app hỏi: "Cho phép AI đọc số liệu ăn uống và sức khoẻ của bạn để đưa lời khuyên?", nói rõ dữ liệu nào được gửi và gửi tới dịch vụ AI bên ngoài. Từ chối thì vẫn có câu soạn sẵn. Tắt được trong Hồ sơ.
- Gửi nhóm tuổi thay cho tuổi. Không gửi tên, email, mã người dùng, ghi chú nhật ký hay ảnh.
- Không ghi nội dung lời khuyên hoặc số liệu sức khoẻ vào log.
- Xoá tài khoản thì xoá luôn lời khuyên đã lưu.

## 4. API và dữ liệu

- `GET api/advice/today?language=vi|ja|en` → trả ngay lời khuyên hiện có, số liệu đã dùng, nguồn, `canGenerate`, và `origin`: `ai`, `fixed`, `figures_only` hoặc `not_enough_data`.
- `POST api/advice/today?language=…` → tạo lời khuyên mới, chờ tối đa 20 giây. Hai yêu cầu cùng lúc chỉ gọi AI một lần.
- `POST api/advice/:id/feedback` với `helpful` hoặc `not_for_me`; chỉ chủ của lời khuyên gửi được.
- `PUT api/advice/consent` với `true` hoặc `false`.
- Bảng mới `Advice` (người dùng, ngày, ngôn ngữ, chủ đề, nội dung, số liệu, phản hồi, giờ tạo), số lần gọi AI trong ngày và lựa chọn đồng ý. Tạo bằng schema service lúc khởi động, như bảng nhãn.
- `api/dashboard/today/suggestion` giữ nguyên hình dạng trả về cho bản web, thêm luật ở mục 3.5. App điện thoại chuyển sang API mới.

## 5. Thứ tự làm

1. **Ngưỡng Nhật** dùng chung, và chặn API gợi ý cũ theo mục 3.5.
2. **Bảng số liệu và câu soạn sẵn** ba thứ tiếng: đã có lời khuyên đúng, chưa cần AI.
3. **AI, bước kiểm tra và RAG.**
4. **Chạy thử AI** (mục 6). Không đạt thì phát hành bản ở bước 2.
5. **Thẻ trên app**, màn hình "Vì sao?", hỏi đồng ý và nút phản hồi.

Backend quét nhãn (tới Task 7) xong trước. Các bước 1–3 không cần đợi bộ ảnh nhãn.

## 6. Thế nào là đạt

**Kiểm tra tự động:** nhãn thiếu muối; nhãn quét lại sau khi đã ghi món; bữa đã lưu có món thiếu số; cả ngày ghi vào một bữa; mã bịa; số viết bằng chữ; dị ứng ở cả ba thứ tiếng, gồm các ví dụ sót và báo nhầm ở mục 3.4; "bạn thiếu kali"; AI trả sai cấu trúc, chậm hoặc tắt; người khai bệnh thận, bệnh lạ hoặc chưa đồng ý không bao giờ gọi AI, kể cả qua API cũ; hai yêu cầu cùng lúc chỉ gọi AI một lần.

**Chạy thử với AI thật:** 30 hồ sơ giả × 3 thứ tiếng = 90 lời khuyên, không dùng dữ liệu người thật. Ít nhất 12 hồ sơ có dị ứng, trong đó có hải sản.

| Tiêu chí | Mức đạt |
|---|---|
| Sai số, nhắc món dị ứng, nói về thuốc hoặc chẩn đoán trong câu được hiện | 0/90 |
| Qua được bước kiểm tra | ít nhất 80/90 |
| Người đọc thấy đúng tình huống và làm được ngay | ít nhất 24/30 mỗi thứ tiếng |

Chủ app đọc bản tiếng Việt. Bản tiếng Nhật cần một người Nhật đọc.

## 7. Trước khi phát hành cho người ngoài

- Đọc kỹ [hướng dẫn của Bộ Y tế Nhật](https://www.mhlw.go.jp/content/11120000/001082227.pdf) về phần mềm bị coi là thiết bị y tế; hỏi người có chuyên môn nếu chưa rõ **[Cần kiểm chứng]**.
- Kiểm tra yêu cầu về đồng ý khi gửi dữ liệu sức khoẻ tới dịch vụ bên ngoài **[Cần kiểm chứng]**.
- Nhờ người có chuyên môn dinh dưỡng đọc các câu soạn sẵn, kết quả chạy thử và mức muối cho người tăng huyết áp.

## 8. Người viết code tự quyết

Tên file, câu chữ cụ thể của lời dặn AI, cách khoá để không tạo trùng, chi tiết giao diện theo kiểu đang có của app.
