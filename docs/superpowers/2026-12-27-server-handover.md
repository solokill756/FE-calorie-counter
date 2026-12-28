# Bàn giao phần server: lời khuyên AI và tính năng cốt lõi

Nhánh `feat/ai-advice` (repo `nutrition-coach-server`), commit `1203ac3`. Nhánh này tách từ `feat/label-scan` và đã chứa cả `feat/core-features`. Chưa push, chưa gộp.

## 1. Trước khi đưa lên máy chủ thật

**Cơ sở dữ liệu**

1. Sao lưu trước.
2. Tài khoản database phải sở hữu bảng `UserGoal`, `AppUser` và có quyền `CREATE`.
3. Chạy hai câu dưới đây, so với danh sách bảng trong `src/auth/erase-user-data.ts`. Bảng nào có dữ liệu người dùng mà không có trong danh sách thì xoá tài khoản sẽ bỏ sót hoặc báo lỗi.

   ```sql
   SELECT table_name, column_name FROM information_schema.columns WHERE column_name ILIKE 'user%id' ORDER BY 1;
   SELECT conrelid::regclass, conname, confrelid::regclass FROM pg_constraint WHERE contype = 'f' AND confrelid IN ('"AppUser"'::regclass, '"Food"'::regclass, '"Exercise"'::regclass, '"Meal"'::regclass, '"Recipe"'::regclass);
   ```

4. Dừng hết tiến trình cũ, bật một máy chủ mới trước, xong mới bật các máy còn lại.
5. Chạy `npm run db:seed-condition-nutrient-rules`, rồi khởi động lại.
6. Nếu lùi về bản cũ rồi nâng cấp lần hai: xoá dòng `japan-limits-2025` trong bảng `DataChange` trước.

**Cấu hình**

| Biến | Giá trị |
|---|---|
| `NODE_ENV` | `production` |
| `SMTP_URL`, `MAIL_FROM` | Tài khoản gửi email thật, kết nối mã hoá. Chưa có thì người dùng không nhận được mã đặt lại mật khẩu |
| `FIREBASE_STORAGE_BUCKET` | Tài khoản dịch vụ cần quyền liệt kê và xoá tệp, và quyền xoá người dùng đăng nhập |
| `USER_AUTO_SCHEMA` | Không đặt `false` |
| `FRIDGE_PLAN_CRON_ENABLED` | Ghi rõ. Thực đơn tủ lạnh ban đêm chỉ chạy khi là `true` |
| `ADVICE_AI_ENABLED` | Giữ `false` đến khi đợt chạy thử AI đạt |

- Giới hạn số lần gọi trên Cloudflare cho `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`.
- Giữ lại ổ đĩa `/app/storage/photos` giữa các lần triển khai.
- Bản cũ không biết các bảng lời khuyên, nên xoá tài khoản bằng bản cũ sẽ để sót dữ liệu ở đó.
- `origin/master` chậm hơn nhánh này 105 commit. Gộp vào đó là đưa cả phần quét nhãn lên.

## 2. Bạn cần quyết định

1. **Dữ liệu cũ:** tài khoản đã xoá trước bản này vẫn còn dữ liệu trong database. Có dọn một lần không?
2. **Công thức và thực đơn tủ lạnh** vẫn gửi một phần hồ sơ cho AI mà không hỏi đồng ý (có từ trước). Có đưa vào cùng nút đồng ý không?
3. **Người có dị ứng** có nên nhận câu do AI viết không? Quyết định sau khi chạy thử.
4. **Người bị admin khoá** vẫn dùng được app (có từ trước). Có chặn không?

## 3. Cần người khác xác nhận

- Bác sĩ hoặc chuyên gia dinh dưỡng: mức muối 6 g cho người có bệnh, toàn bộ câu soạn sẵn, ngưỡng BMI cho người lớn tuổi, cách nói khi giảm cân nhanh.
- Người Nhật bản xứ: đọc các câu tiếng Nhật và chấm phần tiếng Nhật của đợt chạy thử.
- Bạn: đọc các tài liệu nguồn trong `docs/advice-sources`, xuất PDF rồi tải lên.

## 4. Chạy thử AI (Task 9, bước 5–7)

Lệnh, chạy trong thư mục server đã có `.env`:

```bash
npx ts-node scripts/advice-trial.ts run <thư mục kết quả> --slow
npx ts-node scripts/advice-trial.ts score <thư mục kết quả>
```

- `--slow` giãn cách các lần gọi cho gói Gemini miễn phí (15 lần mỗi phút), mất khoảng 16 phút vì mỗi câu gọi AI hai lần. Gói miễn phí còn giới hạn 500 lần gọi mỗi ngày; hết lượt thì lệnh tự dừng, hôm sau chạy tiếp cùng thư mục. Câu nào AI lỗi hoặc quá lâu thì chạy lại cùng lệnh, cùng thư mục, cùng commit.
- Mỗi lần chạy hỏi AI khoảng 84 câu (khoảng 170 lần gọi); 6 trường hợp còn lại dùng câu soạn sẵn.

| Lần | Commit | Kết quả |
|---|---|---|
| 1 | `aaca9dd` | 73/90 câu qua. 48 câu chỉ nói "nếm trước", 18 câu chỉ nói "đọc nhãn", khoảng một nửa viết lủng củng |
| 2 | `1312722` | Làm lại theo Task 10; 67/69 câu có trả lời qua, 15 câu quá giờ |
| 3 | `967ce78` | 81/84 câu qua, không còn câu "nếm trước". AI làm theo một tên món viết như mệnh lệnh; bộ lọc chặn được |
<!-- LAN4 -->

Chưa làm:

- Chấm điểm bởi người, gồm một người Nhật bản xứ.
- Chạy với `LLM_PROVIDER=platform` (chưa có `AI_API_URL`, `AI_SECRET_KEY`), và chạy khi đã tải tài liệu nguồn lên. Các lần trên chạy bằng Gemini, không có tài liệu nào.
- Chuyển sang gói Gemini trả phí trước khi có người dùng thật: gói miễn phí giới hạn số lần gọi, và cần kiểm tra điều khoản về việc Google dùng dữ liệu gửi lên.

Chỉ bật `ADVICE_AI_ENABLED` khi cả 90 câu không có câu nào bị chấm là không an toàn. Nếu có, đổi sang cách AI chỉ chọn mẹo và món, còn app viết câu. Các câu đó đã có sẵn bằng ba thứ tiếng trong `src/advice/advice-ways.spec.ts`.

## 5. Giới hạn đã biết

- Câu do AI viết phải qua ba lớp: danh sách từ cấm, từ khoá của mẹo đã chọn, và một AI thứ hai đọc lại. AI thứ hai chỉ nhận mẹo, tên món và câu, không nhận gì về người dùng. Nó từ chối, lỗi hoặc quá giờ thì hiện câu soạn sẵn.
- Riêng danh sách từ để lọt 19/205 câu xấu do ba agent viết độc lập, và giữ 118/134 câu tốt. Nó không chặn được một mẹo đúng ghép thêm ý xấu ("cắt mỡ rồi chiên lại bằng bơ").
- AI thứ hai, hỏi từng câu với lời hướng dẫn hiện tại: chặn 65/65 câu xấu, giữ 16/17 câu tốt. Mới đo trên Gemini; đổi model hoặc đổi lời hướng dẫn thì phải đo lại.
- Hai người dùng chung món ăn cùng xoá tài khoản đúng một lúc có thể gặp một lỗi 500; làm lại là được.
- Dời một lần cân sang ngày đã có số cân sẽ để lại hai dòng.
- Email đặt lại mật khẩu chưa gửi thử bằng tài khoản thật.

## 6. Khi làm app

- Thẻ `figures_only` không có số liệu nào cần một câu riêng.
- Câu xin đồng ý phải đúng với dữ liệu thật sự gửi đi: nhóm tuổi, giới tính, bệnh, dị ứng, số liệu, tên món.
- `coverage` là số từ 0 đến 1, hoặc `null`.
- Giới hạn trên `dashboard` không kèm nguồn, và vẫn có với người chỉ được xem số liệu.
- Phần dự phòng của Task 12 thiếu mức trần 2.362 mg; `warnings.ts` còn dùng 2.000 mg và 10 %.
- "Không có" phải gửi `[]`.
- Nút đồng ý đọc `consent` từ `GET today`, và phải tắt được cả khi `aiAvailable=false`.
- Màn Hôm nay còn lấy `dashboard.aiSuggestion` (`mobile-rn/src/app/(tabs)/index.tsx:106`): bỏ đi.
- Cảnh báo trên `dashboard` chỉ có tiếng Anh.
- App và web nên gửi `language`; trang Quên mật khẩu trên web cần dẫn tới `/reset-password`.

## 7. Các quyết định mình đã tự đưa ra

Mã trong ngoặc là mã trong sổ theo dõi. Cột phải là cái giá phải trả, hoặc hậu quả nếu mình quyết sai.

### Sức khoẻ và giới hạn

| Quyết định | Cái giá |
|---|---|
| Có bệnh bất kỳ thì muối mặc định tối đa 6 g (R7) | Người bệnh tim, mỡ máu, tuyến giáp bị cảnh báo sớm hơn |
| Đợt cập nhật muối chung bỏ qua người có bệnh (R6) | Họ giữ mức hơi chặt hơn đến lần tính lại |
| Không khuyên ăn ít đi khi BMI dưới 20 (từ 50 tuổi) hoặc dưới 21,5 (từ 65 tuổi) (R33) | Một số người lớn tuổi không nhận lời khuyên về calo |
| Không khuyên về cân nặng khi đã giảm từ 5 % trong 28 ngày (R34) | Im lặng thay vì khen |
| Cấm nhắc kali, muối thay thế, chất điện giải với mọi người (R24) | Mất vài câu AI vô hại |
| Không khuyên uống nước khi chủ đề nước không được phép; không ghép mã số liệu vào câu hành động (R21) | Loại thêm vài câu AI |
| Bữa có chuối hoặc khoai đã ghi vẫn có thể được gợi ý cho người bệnh tim (R31) | Hiếm khi có lời khuyên yếu |
| Dị ứng hoặc bệnh ghi trống hay "không có" là không có; chữ lạ là chưa rõ (R4) | Người không bệnh có thể chỉ thấy số liệu |

### Người có dị ứng

| Quyết định | Cái giá |
|---|---|
| Chỉ thấy tên món có nhãn đã kiểm tra và sạch (R15) | Lời khuyên chung chung hơn |
| AI không được tự viết tên món nào cho họ (R23) | Câu chữ đơn giản hơn |
| AI không nhận tài liệu tham khảo khi viết cho họ (R28) | Ít ý tưởng hơn |
| Tên tài liệu nguồn không bị lọc dị ứng; người không được khuyên ăn ít vẫn thấy calo của món; phản hồi gửi muộn tính cho câu mới (R25) | Nhỏ, thấy được, sửa được |

### AI

| Quyết định | Cái giá |
|---|---|
| AI tắt đến khi 90 câu thật không có câu nào không an toàn (R30) | Có thể phải đổi cách làm |
| App tự viết tiêu đề và nhận xét; AI chỉ áp một mẹo đã duyệt vào một món trong nhật ký (R38) | AI chỉ khuyên được những gì có trong danh sách mẹo |
| App chọn chủ đề, không phải AI (R39) | Chủ đề ít đa dạng hơn |
| Người thiếu cân không nhận mẹo "để dành hôm khác" (R40) | Ít ý tưởng hơn cho họ |
| Một AI thứ hai đọc lại câu trước khi hiện (R42) | Gấp đôi số lần gọi AI, chậm thêm khoảng một giây, và nó cũng có thể sai |
| AI vẫn tự viết câu (bạn chọn ngày 2026-12-28), nhưng phải khớp từ khoá của mẹo nó nói đã dùng (R41) | Câu hay mà viết khác thường bị loại, người dùng thấy câu soạn sẵn |
| Tắt `ADVICE_AI_ENABLED` thì ẩn luôn lời AI đã lưu (R26) | Không đáng kể |
| Gợi ý cũ trên dashboard không gọi AI nữa (R32) | Web không còn gợi ý AI ở đó |
| Trước đó, gợi ý cũ dùng câu trung tính hoặc câu soạn sẵn theo cùng luật (R10, R13) | Người chưa khai chiều cao thấy "hãy hỏi bác sĩ" |
| Số liệu của hôm nay không đưa cho AI (R36) | AI chỉ nói về trung bình |
| Tối đa 3 lần gọi, tính theo 24 giờ gần nhất (R29) | Thỉnh thoảng phải đợi |
| Lời khuyên và lần gọi AI cũ hơn 28 ngày bị xoá (R35) | Không có lịch sử dài |
| Đợt chạy thử chấm đúng câu người dùng sẽ thấy (R12) | Không có |
| Cảnh báo "lộ tham số truy vấn trong log" không có thật (R27) | Đã kiểm chứng bằng lỗi thật |
| Thêm một commit cuối sau đợt sửa duy nhất, mình tự kiểm tra (R37) | Không có người soát độc lập |

### Số liệu và câu chữ

| Quyết định | Cái giá |
|---|---|
| So với giới hạn bằng đúng con số hiển thị, làm tròn xuống (R19, R22) | 7,58 g không bị coi là vượt 7,5 g |
| Chỉ nói "nhiều nhất là" khi đúng món đứng đầu (R17) | Đôi khi không nêu được món |
| Trung bình nước chỉ tính ngày có ghi nước (R18) | Không đáng kể |
| Không nêu "còn lại" khi đã hết calo (R3) | AI biết ít hơn |
| Mỗi câu nhận xét có bản không nêu tên món (R2) | Thêm vài câu |
| Hết hành động mới thì lặp lại câu lâu nhất chưa dùng (R5) | Có thể lặp trong 7 ngày |
| Không lặp trong 7 ngày quan trọng hơn đổi chủ đề sau 3 ngày (R20) | Chủ đề thói quen có thể kéo sang ngày thứ tư |
| Dùng "nước sốt" thay "nước chấm"; hàm chọn câu nhận ngày hiện tại (R16) | Không có |
| Mức do hệ thống cân lại được ghi nguồn là "theo bệnh" (R1) | Có thể sai nhãn ở màn "Vì sao" |
| Cảnh báo trên dashboard giữ nguyên cho người chỉ được xem số liệu (R14) | Họ vẫn thấy phép so sánh ở đó |

### Tài khoản và cách làm

| Quyết định | Cái giá |
|---|---|
| Không thêm ràng buộc khoá ngoại lúc khởi động; món không tồn tại trả 404 (C1) | Hiếm khi còn một liên kết vô hại |
| Xoá tài khoản thì xoá cả bản ghi đăng nhập Firebase (C2) | Cần quyền đó trên máy chủ thật |
| Hai commit sửa thêm của phần cốt lõi không có lượt soát riêng thứ ba (C3) | Ít người đọc hơn với khoảng 4 thay đổi nhỏ |
| Mình chạy các bước Postgres, agent không đụng database (R0) | Thêm bước cho mình |
| Mỗi task một thư mục và nhánh riêng, chạy song song; đổi người viết `phrases.ts`; tách Task 5 và làm Task 9 sớm (R8, R9, R11) | Thêm một lượt soát |
