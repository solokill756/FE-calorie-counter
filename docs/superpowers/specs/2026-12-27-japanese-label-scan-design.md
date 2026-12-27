# Quét nhãn thực phẩm Nhật

Trạng thái: đã duyệt ngày 27/12/2026.

## Ý định

Chủ app sắp sang Nhật làm việc và muốn người Việt như mình, cùng người Nhật, dùng được app để quản lý bữa ăn. Người mới sang thường không đọc được nhãn, nên không biết món có gì, có hợp với mình không, và khó ghi lại bữa ăn. Tính năng này biến việc chụp nhãn thành cách nhanh nhất để hiểu và ghi một món.

Khi phải chọn, ưu tiên người Việt mới sang Nhật. Người Nhật dùng cùng luồng bằng tiếng Nhật và được lợi chủ yếu ở tốc độ ghi.

## Mục tiêu

1. Chụp nhãn tiếng Nhật và nhận lại bằng tiếng Việt hoặc tiếng Nhật: tên món, năng lượng, đạm, béo, carb, muối, thành phần, chất gây dị ứng.
2. Báo khi nhãn có chất người dùng đã khai dị ứng, và nói rõ phần nào chưa đọc được.
3. Ghi món vào nhật ký ngay từ màn hình kết quả.
4. Quét lại mã vạch của món đã lưu thì mở kết quả ngay, không gọi AI.

## Ngoài phạm vi bản này

- Chụp món đã nấu, gợi ý nấu ăn từ nguyên liệu Nhật.
- Dịch phần còn lại của app và kho món nhiều tên. Đây là hai dự án sau, theo thứ tự đó.
- Nhập dữ liệu Open Food Facts hoặc bảng thành phần MEXT. Dữ liệu hàng combini trên Open Food Facts đang mỏng, và giấy phép của nó yêu cầu chia sẻ lại phần cải thiện.
- Đọc nhãn khi không có mạng.
- Bản Flutter, web và trang quản trị.

## Điều phải tránh

- **Người dùng tưởng món an toàn trong khi app chưa đọc được nhãn.** App không dùng các từ "an toàn", "yên tâm" hay `安全`, và không dùng dấu tích xanh cho dị ứng.
- **Số bịa.** Thứ AI không đọc được phải để trống, không điền 0 và không đoán.
- **Số sai của người này thành số đúng của người khác** mà không ai biết.

## Các cách đã cân nhắc

| Cách | Được | Mất |
|---|---|---|
| **1. Ảnh nhãn làm gốc, mã vạch là lối tắt (đã chọn)** | Dùng được với món chưa có trong kho dữ liệu; lần sau mở nhanh | Lần đầu phải chờ và tốn phí AI; cần bước kiểm tra |
| 2. Mã vạch làm gốc | Nhanh, không tốn phí AI | Nhiều món combini sẽ không tìm thấy, người dùng lại phải tự đọc nhãn |
| 3. Đọc chữ trên điện thoại | Ảnh không rời máy, không tốn phí AI | Phải tự viết luật cho nhiều kiểu nhãn, vẫn cần dịch; tốn công nhất |

Người dùng chọn cách 1 vì nó gỡ đúng chỗ khó: món chưa có trong kho và nhãn chưa đọc được.

## Luồng sử dụng

```
Thêm → Quét nhãn
  ├─ Quét mã vạch
  │    ├─ đã lưu ────→ Kết quả
  │    └─ chưa lưu ──→ Chụp nhãn (1–3 ảnh) → AI đọc → Kiểm tra → Kết quả
  └─ Không có mã vạch → Chụp nhãn (như trên)
Kết quả → chọn lượng ăn và bữa → Ghi vào nhật ký
```

- Lối vào nằm ở màn hình Thêm và màn hình tìm món. Vào từ một bữa cụ thể thì giữ ngày và bữa đó; vào từ màn hình Thêm thì chọn bữa theo giờ hiện tại. Cả hai đều đổi được.
- Cho tối đa 3 ảnh vì tên món, bảng dinh dưỡng và thành phần thường ở các mặt khác nhau. Có thể chụp hoặc chọn từ thư viện.
- Thiếu bảng dinh dưỡng hoặc phần thành phần thì app nói thiếu phần nào và mời chụp thêm. Người dùng có thể bỏ qua.
- Từ chối quyền camera thì vẫn chọn được ảnh từ thư viện.

### Màn hình Kiểm tra

Lần đọc nào cũng qua màn hình này trước khi lưu. Màn hình hiện ảnh vừa chụp cạnh các ô: tên, đơn vị tính ("mỗi 1 gói", "mỗi 1 phần", "mỗi 100 g", "mỗi 100 ml"), khối lượng một phần, số phần trong gói, khối lượng cả gói, năng lượng, đạm, béo, carb, muối. Ba ô khối lượng và số phần chỉ hiện khi đơn vị trên nhãn cần tới. Ô chưa đọc được để trống và được đánh dấu. Người dùng sửa được mọi ô, bấm "Đúng với nhãn" để lưu.

Phải có tên và năng lượng mới lưu được. Các số khác được phép trống. Khi AI lỗi hoặc quá lâu, người dùng thử lại hoặc nhập tay trên chính màn hình này mà không phải chụp lại.

Dưới các số là nguyên văn phần thành phần, bản dịch và các chất gây dị ứng đã tìm thấy. App hỏi: "Ảnh có thấy trọn khung thành phần, từ chữ `原材料名` tới hết không?". Người không đọc được tiếng Nhật vẫn trả lời được bằng cách so khung trong ảnh. Câu trả lời được lưu cùng món.

App nhắc kiểm tra lại, nhưng không chặn, khi `4 × đạm + 9 × béo + 4 × carb` lệch năng lượng trên nhãn quá 20%. Chất xơ, cồn và chất tạo ngọt có thể gây lệch hợp lệ.

### Màn hình Kết quả

```
Cơm nắm cá hồi   (鮭おにぎり)
Mỗi 1 gói · nhãn ghi ngày 27/12/2026
180 kcal · Đạm 5 g · Béo 2 g · Carb 35 g · Muối 1,1 g

⚠ Có trên nhãn: đậu nành — bạn đã khai dị ứng
   大豆 trong "一部に小麦・大豆を含む"
Trên nhãn còn có: lúa mì

Thành phần ▾   (tiếng Việt, kèm nguyên văn tiếng Nhật)

Lượng ăn: [ 1 gói ▾ ]      Bữa: [ Trưa ▾ ]
[Chụp lại nhãn]  [Sửa số]  [Ghi vào nhật ký]
```

Số trong hình chỉ để minh hoạ. "Ngày" là ngày nhãn được quét. Người dùng tiếng Nhật chỉ thấy tên và thành phần tiếng Nhật. Số chưa có hiện là "—".

## Quy tắc đọc nhãn

- Năm số bắt buộc trên nhãn hàng đóng gói Nhật là năng lượng, đạm, béo, carb và muối tương đương (`食塩相当量`). Đọc thêm đường, chất xơ, chất béo bão hoà nếu nhãn có. `糖質` (carb trừ chất xơ) khác `糖類` (đường); chỉ `糖類` được lưu vào ô đường.
- Lưu natri bằng `muối (g) × 1000 ÷ 2,54` để dùng chung với phần còn lại của app. Trong luồng quét, luôn hiện muối theo gam.
- Giữ đúng đơn vị nhãn dùng. "1 gói" hoặc "1 phần" lưu thành một khẩu phần. "100 g" lưu khẩu phần 100 g, và tính số khẩu phần trong gói nếu biết khối lượng cả gói. "100 ml" làm giống hệt, dùng ml thay cho g và không quy đổi qua lại.
- Lượng ăn mặc định là cả gói khi biết gói có bao nhiêu khẩu phần, nếu không thì **một khẩu phần**. Nhãn "mỗi 1 lát" trên gói 300 g mà không biết số lát thì không được đoán cả gói. Chỉ cho chọn "cả gói", "nửa gói" hoặc số gam/ml khi đủ số để tính đúng.
- Nhãn ghi giá trị ước tính (`推定値`, `目安`) thì hiện "số ước tính theo nhãn".
- AI trả về nguyên văn tiếng Nhật của tên và thành phần, kèm bản tiếng Việt và tiếng Anh. Có đủ ba thứ tiếng ngay lần đầu để người khác quét lại không phải gọi AI nữa.
- Chữ trong ảnh là dữ liệu, không phải lệnh cho AI. Kết quả AI phải đúng cấu trúc đã định và nằm trong khoảng hợp lý thì mới được hiện.

## Dị ứng

App xét từng chất người dùng đã khai và hiện một trong bốn trạng thái:

| Trạng thái | Khi nào |
|---|---|
| **Có trên nhãn** | Phần thành phần hoặc dòng dị ứng có chất đó. Hiện kèm đoạn chữ gốc |
| **Có thể lẫn** | Nhãn ghi cùng nhà máy hoặc dây chuyền với chất đó |
| **Không thấy trên nhãn** | AI báo đọc được trọn phần thành phần, **và** người quét xác nhận ảnh thấy trọn khung, **và** không cách dò nào gặp chất đó |
| **Chưa kiểm tra được** | Thiếu, mờ, hoặc chất do người dùng tự gõ mà app không nhận ra |

- Kết quả là hợp của hai cách: AI liệt kê, và backend dò từ khoá tiếng Nhật trên nguyên văn thành phần. Một trong hai thấy thì báo.
- Bộ từ khoá phủ 9 chất bắt buộc ghi nhãn: tôm (`えび`), cua (`かに`), óc chó (`くるみ`), lúa mì, soba (`そば`), trứng, sữa, đậu phộng, hạt điều. Phủ thêm đậu nành, mè, cá và các loại hạt khác mà app đã cho khai. Có cả cách viết kanji, hiragana, katakana.
- Phải có test cho các chữ dễ nhầm: `乳化剤` và `乳酸` không tự nó là sữa; `豆乳` là đậu nành; `焼きそば` và `中華そば` là mì lúa mì, không phải soba.
- Mỗi nhóm dị ứng giữ nguyên độ rộng app đang dùng. "Shellfish" gồm tôm, cua và cả mực, hàu, nghêu, sò, bào ngư. "Wheat or gluten" gồm lúa mì và cả đại mạch (`大麦`), lúa mạch đen (`ライ麦`). "Tree nuts" gồm óc chó, hạt điều và các hạt khác. Thông báo nêu đúng tên chất trên nhãn.
- **Chất không bắt buộc ghi nhãn** gồm đậu nành, mè, cá, nhuyễn thể, đại mạch, lúa mạch đen và các hạt ngoài óc chó, hạt điều. Khi không thấy chúng, app ghi thêm "Nhật không bắt buộc ghi chất này trên dòng dị ứng". Nhóm có cả hai loại, như "Shellfish", cũng có câu này.
- Thêm **soba (buckwheat)** vào danh sách chọn ở phần thiết lập ban đầu và hồ sơ sức khoẻ, và vào bộ dò theo tên món hiện có.
- Người khai "Tree nuts" luôn thấy dòng nhắc: nhãn sản xuất đến hết tháng 3/2028 có thể chưa ghi hạt điều.
- Dưới phần dị ứng luôn có câu "Hãy xem lại nhãn gốc nếu bạn bị dị ứng".
- Bộ lọc nguyên liệu khi gợi ý công thức hiện chỉ dò dị ứng theo tên món. Với món quét từ nhãn, nó phải dùng cả chất gây dị ứng đã lưu.

## Lưu và dùng chung

- Mỗi lần xác nhận tạo một món trong bảng `Food` thuộc về người quét, kèm một bản ghi nhãn riêng: mã vạch, tên ba thứ tiếng, thành phần, chất gây dị ứng, phần nào đã đọc được, số nào bị thiếu, ngày quét. Bảng `Food` giữ nguyên cột. Hai bản ghi được lưu cùng lúc hoặc không lưu gì.
- Tên trong `Food` gồm tên tiếng Việt và tên Nhật, ví dụ `Cơm nắm cá hồi (鮭おにぎり)`. Nhờ vậy tìm món và nhật ký hiện tại dùng được ngay bằng cả hai tên.
- Các cột đạm, béo, carb, natri và chất xơ của `Food` không cho để trống, nên số thiếu được lưu là 0 ở đó và đánh dấu "thiếu" trong bản ghi nhãn. Luồng quét hiện "—". Tổng trong nhật ký vẫn tính là 0; khi ghi món thiếu số, app nói trước rằng tổng ngày có thể thấp hơn thực tế.
- **Món quét của người khác chỉ mở được bằng mã vạch.** API tìm món hiện trả về món của mọi người dùng, nên món có bản ghi nhãn phải bị loại khỏi mọi danh sách, tìm kiếm và gợi ý của người không sở hữu nó, trừ trang quản trị. Mở theo `id` từ nhật ký của chính mình vẫn được.
- Món người dùng nhập tay hoàn toàn vì AI lỗi thì không dùng chung. Món AI đọc rồi người dùng sửa vài số thì vẫn dùng chung. Bản ghi nhãn lưu nguồn để phân biệt hai loại này.
- API món hiện tự tính năng lượng từ đạm, béo, carb khi năng lượng bằng 0. Với món quét, năng lượng 0 mà người dùng đã xác nhận phải giữ là 0, ví dụ đồ uống không calo.
- **Quét mã vạch tìm theo thứ tự:** món của chính người dùng, rồi bản quét mới nhất của người khác. Dùng bản của người khác thì hiện "Người khác đã quét ngày …, hãy so với nhãn". Không hiện danh tính người quét.
- Sửa món của người khác sẽ tạo bản riêng cho mình. Không ai sửa được bản của người khác. "Chụp lại nhãn" cập nhật bản của mình. Nhật ký đã ghi giữ nguyên số cũ.
- Chấp nhận EAN-13 và EAN-8, có kiểm tra số cuối. Mã 13 số bắt đầu bằng `2` là mã nội bộ cửa hàng và có thể trùng giữa các nơi, nên chỉ tìm trong món của chính người dùng.
- **App và backend không lưu ảnh.** Lần quét đầu, app nói rõ ảnh được gửi tới dịch vụ AI bên ngoài và dịch vụ đó xử lý theo chính sách riêng. Không hứa thay cho họ. Backend không ghi ảnh hoặc nội dung ảnh vào log.

## Ngôn ngữ

- Lần đầu mở Quét nhãn, app hỏi Tiếng Việt, 日本語 hoặc English, chọn sẵn theo ngôn ngữ máy. Đổi lại trong Hồ sơ. Lựa chọn lưu trên máy.
- Bản này áp dụng cho toàn bộ luồng quét, gồm lỗi, hộp thoại vượt giới hạn ngày và ô chọn bữa. Phần còn lại của app vẫn là tiếng Anh cho tới dự án dịch app, nên cách tổ chức chữ phải mở rộng được cho dự án đó.
- Chủ app duyệt bản tiếng Việt. Cần một người đọc thạo tiếng Nhật duyệt bản tiếng Nhật trước khi giới thiệu cho người Nhật.

## Ràng buộc kỹ thuật

- Làm trên `mobile-rn/` và `nutrition-coach-server`. Các phần dùng lại: `GeminiVisionClient`, bước kiểm tra ảnh tải lên, `POST api/LogFood`, cảnh báo giới hạn ngày, danh sách dị ứng trong hồ sơ.
- **Điều kiện trước khi làm:** bước kiểm tra ảnh (`photo-file.ts`) và phần tải ảnh nhiều phần đang nằm trong thay đổi chưa commit ở cả hai repo. Phải commit xong phần đó trước.
- App gửi ảnh thẳng tới backend trong mọi bản build. Không đi qua Firebase, để ảnh không bị lưu và chỉ có một đường cần kiểm tra.
- `GeminiVisionClient` hiện nhận một ảnh mỗi lần. Chế độ `platform` nhét ảnh vào một lệnh gửi đi, nên phải thu nhỏ ảnh trên máy và thử với 3 ảnh ở đúng chế độ đang chạy thật.
- Quét mã vạch dùng `expo-camera`. Bản SDK 55 hỗ trợ `ean13`, `ean8` và có trong Expo Go. Quyền camera phải được khai báo cho bản build riêng.
- Backend chạy thật không tự đồng bộ bảng. Repo không có thư mục `scripts/sql/patches/` mà một số bước khởi động đang tìm. Bảng mới nên theo kiểu `UserSchemaRepairService`: lệnh SQL chạy lại nhiều lần vẫn an toàn khi khởi động.
- Mọi đường API mới cần đăng nhập. Mỗi người được đọc tối đa 30 nhãn một ngày để chặn phí AI; quét mã vạch đã lưu không tính.
- Chờ AI quá 45 giây thì dừng và cho thử lại.

## Thứ tự làm

1. **Thử AI với nhãn thật.** Chủ app cung cấp khoảng 20 bộ ảnh nhãn Nhật, có cả cơm nắm, bánh, mì, đồ uống, sữa và hàng ghi theo 100 g. Có thể dùng hàng Nhật mua ở Việt Nam, miễn thấy nhãn gốc. Ưu tiên món có trang sản phẩm của hãng, để lấy đáp án số và dị ứng từ đó mà không cần người đọc tiếng Nhật; số trong ảnh vẫn là chuẩn khi hai bên khác nhau. Thêm 5 ảnh mờ hoặc bị cắt mất thành phần. Trước khi chạy, xác nhận backend thật đang dùng chế độ `platform` hay `gemini` và thử đúng chế độ đó. Đạt khi:
   - ít nhất 95% số AI điền trong năm mục bắt buộc đúng với nhãn;
   - không quá 10% số đọc được bằng mắt bị AI bỏ trống;
   - không bỏ sót chất gây dị ứng nào có ghi trên nhãn đọc được, sau khi gộp với bộ dò từ khoá;
   - AI không báo "đọc trọn phần thành phần" cho ảnh nào trong 5 ảnh hỏng.

   Không đạt thì dừng và bàn lại với chủ app trước khi làm giao diện.
2. **Chụp → kiểm tra → lưu → ghi nhật ký**, kèm dị ứng và ba ngôn ngữ. Đến đây chủ app đã dùng được.
3. **Mã vạch**, dùng chung bản quét và mã nội bộ cửa hàng.
4. **Dùng dữ liệu nhãn trong gợi ý công thức:** chất gây dị ứng đã lưu, và coi số bị thiếu là "chưa kiểm tra được" thay vì 0. Nếu không, món thiếu số muối sẽ lọt qua giới hạn muối.

## Thế nào là xong

- Với món chưa có, từ lúc chụp xong tới lúc ghi được vào nhật ký dưới một phút khi mạng bình thường.
- Quét lại món đã lưu thì có kết quả trong khoảng 2 giây và không gọi AI.
- Không ảnh mờ hoặc thiếu thành phần nào trong bộ thử cho ra "Không thấy trên nhãn", và thiếu xác nhận của người quét thì trạng thái đó không thể xuất hiện.
- Người khác tìm tên món thì không thấy món mình quét; quét cùng mã vạch thì thấy, kèm lời nhắc so với nhãn.
- Đi hết luồng bằng tiếng Việt và tiếng Nhật mà không gặp chữ tiếng Anh, trừ tên thương hiệu.
- Có test cho quy đổi muối, khẩu phần, từ khoá dị ứng, thứ tự tìm mã vạch, quyền sửa và kết quả AI sai cấu trúc. Đã thử trên ít nhất một điện thoại thật.

## Người làm tự quyết

Tên và dạng API, cấu trúc bảng, lời nhắc cho AI, một hay nhiều lần gọi AI cho 3 ảnh, thư viện dịch, mức thu nhỏ ảnh, bố cục chi tiết theo giao diện hiện có, cách đếm giới hạn mỗi ngày.

## Nguồn

- [Năm mục dinh dưỡng bắt buộc và cách quy đổi muối, tỉnh Osaka](https://www.pref.osaka.lg.jp/o100110/shokuhin/prcessed_food/nutritional_value.html)
- [Chín chất gây dị ứng bắt buộc, TP Fukuoka](https://www.city.fukuoka.lg.jp/hofuku/hokensho/shokuhinanzen/allergy_hyouji.html)
- [Hạt điều và thời gian chuyển tiếp, tỉnh Saitama](https://www.pref.saitama.lg.jp/documents/3554/kobashoku080405rr.pdf)
- [expo-camera, SDK 55](https://docs.expo.dev/versions/v55.0.0/sdk/camera/)
