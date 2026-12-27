# Core Features Clean-up Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App điện thoại chỉ còn phần cốt lõi và dùng nhanh hơn: một màn hình "Hôm nay", sửa và ăn lại được món đã ghi, hồ sơ sửa được, tổng kết tuần, tài khoản làm đúng điều nó nói.

**Architecture:** Phần tạm cất được ẩn bằng một file cờ, giữ nguyên code và API. Server thêm hai đường sửa và chép nhật ký, thêm trường cho hồ sơ và tổng kết tuần, xoá dữ liệu thật và gửi email đặt lại mật khẩu. App gộp Dashboard với Diary, gộp Goal và Health profile vào Hồ sơ.

**Tech Stack:** NestJS 11, TypeORM, Postgres, Jest; Expo 55, React Native, React Query; `nodemailer` (gói mới, chỉ ở server).

**Spec:** [2026-12-27-core-features-review.md](../specs/2026-12-27-core-features-review.md), chủ app duyệt ngày 27/12/2026. Chỗ nào khác với [thiết kế AI tư vấn](../specs/2026-12-27-ai-advice-design.md) thì theo thiết kế AI tư vấn.

**Đường dẫn:** `[server]` là `nutrition-coach-server`, `[app]` là `FE-calorie-counter/mobile-rn`.

## Trước khi bắt đầu

- **Task 1–5 (server)** làm được ngay, trên nhánh `feat/core-features` tách từ nhánh mới nhất trong `feat/label-scan` và `feat/ai-advice`.
- **Task 6–13 (app)** chỉ bắt đầu sau khi chủ app commit 71 mục đang dở, vì chúng sửa gần như đúng các file đó.
- Task 5 cần chủ app chọn nơi gửi email và tự đặt khoá vào `.env`. Phần code và test không cần khoá.
- Lệnh test giống [kế hoạch AI tư vấn](2026-12-27-ai-advice.md).

**Thứ tự giữa ba kế hoạch, để không sửa một màn hình hai lần:**

1. Server của AI tư vấn (Task 1–8), rồi server của kế hoạch này (Task 1–5). Không cần đợi app.
2. Commit 71 mục đang dở, rồi app của kế hoạch này (Task 6–13).
3. App của AI tư vấn (Task 10–12).
4. App của phần quét nhãn (Task 8–14), khi bộ thử nhãn đã đạt. Ở Task 12 của kế hoạch đó, danh sách dị ứng nằm trong `src/features/profile/health-section.tsx`, không còn ở `src/app/profile/health.tsx`.

## Không làm trong kế hoạch này

Ngưỡng Nhật, chặn gợi ý AI cũ, thẻ lời khuyên và mức dự phòng trong `warnings.ts` (đã nằm ở kế hoạch AI tư vấn). Quét nhãn, dị ứng soba (kế hoạch quét nhãn). Dịch các màn hình còn lại, thư viện món nhiều thứ tiếng và tìm theo nghĩa, ảnh món ăn, nấu ăn: mỗi phần cần thiết kế riêng.

## Global Constraints

- "Tạm cất" là ẩn khỏi app điện thoại. Không xoá API, bảng hay dữ liệu; web và trang quản trị vẫn chạy như cũ.
- Màn hình viết lại hoặc viết mới có đủ `vi`, `ja`, `en`, dùng `useLabelLanguage()`. Màn hình chỉ sửa nhỏ giữ tiếng Anh tới giai đoạn dịch.
- Muối hiện bằng gam: `natri mg * 2.54 / 1000`, một chữ số thập phân. Không hiện chữ "Sodium" ở màn hình viết lại.
- Không chấm điểm, không báo "thiếu" chất, không bắt bấm hoàn thành ngày.
- Không gọi AI ở bất kỳ phần nào của kế hoạch này.
- Commit kết thúc bằng dòng `Co-Authored-By` của model đã làm.

## Review Focus

1. Bấm đúp "Ăn lại" hoặc "Chép hôm qua": chỉ thêm một lần. → Task 2, Task 9
2. Mở app lúc 23:59, để qua nửa đêm rồi ghi món: món vào đúng ngày đang hiện trên màn hình, và "Hôm nay" chuyển sang ngày mới khi mở lại. → Task 8
3. Người đang dùng mục tiêu cũ đã bị bỏ khỏi danh sách (ví dụ `plan_meals`): mở và lưu Hồ sơ không làm đổi mục tiêu hay calo. → Task 10
4. Xoá tài khoản khi người khác đã ghi món do người này tạo: nhật ký của người kia còn nguyên. → Task 4
5. Điện thoại đang có lịch nhắc lúc 0:00 từ bản cũ: cập nhật app là mất lịch đó dù chưa mở phần cài đặt nhắc. → Task 7

## Điểm kế hoạch tự quyết

- **Giữ "bệnh thận" và "tuyến giáp"**, thêm câu "App không có mức riêng cho bệnh này. Hãy hỏi bác sĩ." Đề xuất cũ nêu cả hai cách. Giờ phải giữ, vì phần AI tư vấn dựa vào lựa chọn này để **không** đưa lời khuyên cho người bệnh thận.
- **Tắt cả ba cảnh báo "Low"** (đạm, chất xơ, kali), không chỉ hai. Cả ba đều hiện từ sáng khi mới ghi một món.
- **Công thức đã lưu** ẩn cùng phần nấu ăn; dữ liệu vẫn còn.
- **Sửa lượng món đã ghi thì nhân theo tỷ lệ số đã lưu**, không đọc lại món gốc, để nhật ký cũ không đổi khi nhãn đổi.
- **`dietType` để nguyên**: web vẫn dùng nó cho câu hỏi "bao lâu lên thực đơn một lần". App chỉ thôi hỏi.

## File Structure

| File | Trách nhiệm |
|---|---|
| `[server] src/nutrition/log-food.service.ts`, `log-food.controller.ts`, `dto/update-log-food.dto.ts`, `dto/copy-log-food.dto.ts` | Sửa và chép món đã ghi |
| `[server] src/users/user-health-profile.service.ts`, `src/weight/weight.service.ts` | Mức vận động, cân nặng mục tiêu, giữ calo tự đặt |
| `[server] src/auth/erase-user-data.ts`, `erase-user-photos.ts` | Xoá dữ liệu thật |
| `[server] src/common/mail/mail.service.ts`, `src/auth/reset-email.ts` | Gửi email |
| `[app] src/lib/features.ts` | Cờ phần tạm cất |
| `[app] src/features/diary/{meal-for-time,today-copy,entry-sheet,water-row}.ts(x)` | "Hôm nay" |
| `[app] src/features/notifications/reminder-settings.ts` | Giờ nhắc |
| `[app] src/features/profile/{body,health,goal,reminder}-section.tsx`, `profile-copy.ts` | Hồ sơ gộp |
| `[app] src/features/progress/week.ts` | Tính tổng kết tuần |

---

# Giai đoạn 1: Server

### Task 1: [server] Tắt thực đơn nửa đêm, cảnh báo "Low", thêm số cho tuần

**Files:**
- Modify: `src/recipe-builder/fridge-meal-planner.service.ts:374-378`, `src/dashboard/dashboard-alert.service.ts:102-172`, `src/progress/progress.service.ts`, `.env.example`
- Test: các file `.spec.ts` tương ứng

**Interfaces — Produces:** mỗi dòng `days[]` của `GET api/progress/trends` có thêm `sodiumMg: number`, `loggedItems: number`; các trường cũ giữ nguyên.

- [ ] **Step 1: Viết test hỏng**
  - `handleDailyCron` không đọc database khi `FRIDGE_PLAN_CRON_ENABLED` trống, `"false"` hoặc `"yes"`; chạy khi `"true"` hoặc `"TRUE"`.
  - Đạm 5 g, chất xơ 0, kali 0 → `buildDailyAlerts` trả `[]`. Natri vượt → vẫn có `High Sodium`. `buildHealthNutrients` không đổi.
  - `getTrends`: ngày có hai món 500 và 700 mg natri → `sodiumMg: 1200`, `loggedItems: 2`; ngày trống → 0 và 0. `summary` không đổi.
- [ ] **Step 2:** Chạy `npx jest --config jest.config.cjs src/recipe-builder src/dashboard src/progress src/nutrition`. Mong đợi: FAIL ở test mới.
- [ ] **Step 3: Viết.** Xoá `MIN_ALERT_RULES` và nhánh dùng nó. `DiaryDaySummary` thêm `itemCount`. `.env.example` ghi `FRIDGE_PLAN_CRON_ENABLED=false`.
- [ ] **Step 4:** Chạy lại và kiểm kiểu. Mong đợi: PASS.
- [ ] **Step 5:** `git commit -m "feat: stop midnight plans and low-nutrient alerts, add salt to trends"`

### Task 2: [server] Sửa và chép món đã ghi

**Files:**
- Create: `src/nutrition/dto/update-log-food.dto.ts`, `src/nutrition/dto/copy-log-food.dto.ts`
- Modify: `src/nutrition/log-food.service.ts`, `src/nutrition/log-food.controller.ts`
- Test: `src/nutrition/log-food.service.spec.ts`, `log-food.controller.spec.ts`

**Interfaces — Produces:**
- `PATCH api/LogFood/:id` thân `{ meal?: "breakfast" | "lunch" | "dinner" | "snack"; numberOfServings?: number; servingSize?: number }` → món theo dạng của `GET api/LogFood`.
- `POST api/LogFood/copy` thân `{ ids: number[]; loggedOn: string; meal?: …; requestId: string }` → `{ ids: number[] }`. `ids` 1–50 phần tử, không trùng; `requestId` là UUID do app tạo.

- [ ] **Step 1: Viết test hỏng cho sửa**
  - 1 phần, 200 kcal, 500 mg natri → `numberOfServings: 1.5` → 300 kcal, 750 mg; mọi chất khác nhân cùng tỷ lệ; `foodRepo` không được đọc để tính.
  - Đổi cả `servingSize` 100 → 50 và số phần 1 → 2 → số dinh dưỡng không đổi.
  - Chỉ đổi `meal` → số không đổi, `Meal` và `MealType` khớp nhau. Món ghi nhanh (`servingSize` null) sửa được số phần; gửi `servingSize` cho nó → 400.
  - Số phần 0, âm, trên 1000; thân rỗng; `meal: "brunch"` → 400. Món của người khác hoặc đã xoá → 404.
  - Phát `emitDiaryChanged` với **ngày của món**, không phải hôm nay. Xoá món cũng vậy.
- [ ] **Step 2: Viết test hỏng cho chép**
  - Ba món → ba dòng mới có cùng số dinh dưỡng, tên, lượng; `LoggedAt` là 12:00 UTC của `loggedOn`; không gửi `meal` thì giữ bữa cũ.
  - `CreatedAt` của bản chép giữ theo bản gốc: phần AI tư vấn so nó với lúc quét nhãn.
  - Chép được món đã bị xoá khỏi thư viện. Có một `id` của người khác → 404, không dòng nào được thêm.
  - Gửi hai lần cùng `requestId`, kể cả cùng lúc → chỉ thêm một lần, hai lần trả cùng `ids`.
- [ ] **Step 3:** Chạy `npx jest --config jest.config.cjs src/nutrition/log-food`. Mong đợi: FAIL.
- [ ] **Step 4: Viết.** Bảng `"LogFoodCopy" ("UserId" bigint, "RequestId" uuid, "Ids" jsonb, "CreatedAt" timestamptz, PRIMARY KEY ("UserId", "RequestId"))` tạo trong một dịch vụ schema mới của `nutrition`, theo mẫu `FoodLabelSchemaService`. Chép trong một transaction: giữ `RequestId` trước, thêm dòng sau; dòng cũ hơn 2 ngày thì dọn trong cùng lượt.
- [ ] **Step 5: Kiểm trên Postgres dùng tạm:** 20 yêu cầu cùng lúc, cùng `requestId` → đúng một bộ dòng mới.
- [ ] **Step 6:** Chạy lại và kiểm kiểu. Mong đợi: PASS.
- [ ] **Step 7:** `git commit -m "feat(diary): edit and copy logged foods"`

### Task 3: [server] Hồ sơ sửa được, calo tự đặt không bị đè

**Files:**
- Modify: `src/users/dto/update-health-profile.dto.ts`, `src/users/user-health-profile.service.ts`, `src/users/user-schema-repair.service.ts`, `src/weight/weight.service.ts:287-365`, `src/auth/auth.service.ts:297-362,1070`, `src/nutrition/entities/user-goal.entity.ts`
- Test: `user-health-profile.service.spec.ts`, `weight.service.spec.ts`, test của `auth.service`

**Interfaces — Produces:**
- `PATCH` hồ sơ sức khoẻ nhận thêm `activityLevel?: "sedentary" | "light" | "moderate" | "active" | "very_active"` và `goalWeightKg?: number | null` (20–400).
- `UserGoal.customCalories: boolean` (cột `CustomCalories`, mặc định `false`); hồ sơ trả về có `customCalories: boolean`.
- `PATCH users/goal`: có `targetCalories` → `customCalories: true`; không có → tính lại và `false`.

- [ ] **Step 1: Viết test hỏng**
  - Đổi `sedentary` → `active` → calo và ngưỡng tính lại. Calo tự đặt 1.800 → vẫn 1.800, ngưỡng tính theo 1.800.
  - Ghi cân nặng mới: calo tự đặt giữ nguyên; calo tự tính thì tính lại như hiện nay.
  - `goalWeightKg: null` xoá mục tiêu; không gửi thì giữ nguyên; chỉ đổi cân nặng mục tiêu không tính lại ngưỡng.
  - `activityLevel: "beginner"`, `goalWeightKg: 5` → 400.
  - Dòng cũ có calo khác mức tính và `customCalories: false` → sửa hồ sơ vẫn giữ calo đó, như hành vi hiện tại.
- [ ] **Step 2:** Chạy `npx jest --config jest.config.cjs src/users src/weight src/auth`, thấy FAIL; viết; thêm `ALTER TABLE "UserGoal" ADD COLUMN IF NOT EXISTS "CustomCalories" boolean NOT NULL DEFAULT false` vào `UserSchemaRepairService`; chạy lại cùng kiểm kiểu, thấy PASS.
- [ ] **Step 3:** `git commit -m "feat(profile): edit activity and goal weight, keep custom calories"`

### Task 4: [server] Xoá tài khoản là xoá dữ liệu

**Files:**
- Create: `src/auth/erase-user-data.ts`, `src/auth/erase-user-photos.ts`
- Modify: `src/auth/auth.service.ts:508-540`, `.env.example`
- Test: `src/auth/erase-user-data.spec.ts`, `erase-user-photos.spec.ts`, test của `auth.service`

**Interfaces:**
- Consumes: `eraseAdvice(manager, userId)` nếu kế hoạch AI tư vấn đã làm.
- Produces: `eraseUserData(manager: EntityManager, userId: number): Promise<void>`; `eraseUserPhotos(userId: number): Promise<{ failed: string[] }>`.

- [ ] **Step 1: Viết test hỏng**
  - Xoá hết dòng của người đó trong: `LogFood`, `LogFoodCopy`, `ExerciseLog`, `WaterLog`, `Weight`, `DailyDiaryStatus`, `DailyNutritionSummary`, `UserGoal`, `UserHealthCondition`, `UserNutritionalThreshold`, `UserStapleFood`, `UserNotification`, `UserExternalAccount`, `UserSession`, `FridgeManualPlanGeneration`, `FoodLabelRead`, `Meal` và `MealFood`, `Recipe` cùng `RecipeIngredient` và `RecipeStep`, ba bảng `Advice*`.
  - `Food` và `Exercise` do họ tạo: không ai khác dùng thì xoá, kéo theo `FoodLabel`; có người khác dùng trong nhật ký, bữa, công thức hoặc món thường dùng thì giữ, đặt `UserId = NULL`.
  - `AppUser` còn một dòng trống: `Email`, `PasswordHash`, `AvatarUrl`, `Age`, `Sex`, `Weight`, `StartWeight`, `GoalWeight`, `Height`, `DietType`, `Allergies`, `MealSplits`, `PasswordResetToken` đều `NULL`; `DisplayName` là `Deleted user`; `DelFlag` là `true`.
  - Lỗi giữa chừng → không gì bị xoá. Token cũ → 401. Email đó đăng ký lại được và bắt đầu trống.
  - Một test liệt kê mọi entity có cột `UserId` và hỏng nếu có entity không nằm trong danh sách xoá, để bảng thêm sau này không bị quên.
  - Ảnh: xoá thư mục `storage/photos/<id>`; xoá trên Firebase các tiền tố `avatar-images/`, `ingredient-images/`, `recipe-images/`, `meal-images/`, `weight/` + `<id>/` khi có `FIREBASE_STORAGE_BUCKET`. `userId` không phải số nguyên dương → từ chối, không đụng ổ đĩa. Lỗi xoá ảnh không làm hỏng việc xoá tài khoản, nhưng ghi log mã người dùng và tiền tố còn sót.
- [ ] **Step 2:** Chạy `npx jest --config jest.config.cjs src/auth`, thấy FAIL; viết trong một transaction, xoá bảng con trước; ảnh xoá sau khi transaction xong; chạy lại, thấy PASS.
- [ ] **Step 3: Chạy thật trên Postgres dùng tạm** với hai người, người B đã ghi một món do A tạo và một món quét của A. Xoá A: mọi bảng không còn dòng nào của A, nhật ký của B y nguyên từng số, B không tìm thấy món quét của A.
- [ ] **Step 4:** `git commit -m "feat(account): erase personal data when an account is deleted"`

### Task 5: [server] Email đặt lại mật khẩu

**Files:**
- Create: `src/common/mail/mail.service.ts`, `src/auth/reset-email.ts`
- Modify: `src/auth/auth.service.ts:541-570`, DTO quên mật khẩu, `src/common/common.module.ts`, `package.json`, `.env.example`
- Test: `src/common/mail/mail.service.spec.ts`, `src/auth/reset-email.spec.ts`, test của `auth.service`

**Interfaces — Produces:**
- `MailService.send(message: { to: string; subject: string; text: string }): Promise<void>`, đọc `SMTP_URL`, `MAIL_FROM`.
- `resetEmail(token: string, minutes: number, language: "vi" | "ja" | "en"): { subject: string; text: string }`
- `POST` quên mật khẩu nhận thêm `language?`, mặc định `en`.

- [ ] **Step 1: Viết test hỏng**
  - Email có link `calorie-counter-rn://recover?token=…`, có mã trên một dòng riêng để sao chép, có số phút còn hiệu lực, có câu "Nếu bạn không yêu cầu, hãy bỏ qua email này."
  - Email có hay không trong hệ thống đều trả `{ success: true }`, và trả lời không chờ gửi xong.
  - Production: không trả `resetToken` kể cả khi gửi lỗi. Ngoài production: như hiện nay.
  - Yêu cầu lần hai trong 60 giây → không gửi thêm và mã cũ vẫn dùng được.
  - Thiếu `SMTP_URL` ở production → ghi lỗi `password reset email is not configured`, không ném lỗi. Log không có mã và địa chỉ email.
  - Đặt lại xong → mã hết hiệu lực và mọi phiên cũ bị đăng xuất.
- [ ] **Step 2:** `npm install nodemailer` và `npm install -D @types/nodemailer`. Chạy `npx jest --config jest.config.cjs src/auth src/common`, thấy FAIL; viết; chạy lại cùng kiểm kiểu, thấy PASS.
- [ ] **Step 3:** `git commit -m "feat(auth): email password reset codes"`
- [ ] **Step 4: Khi chủ app đã đặt `SMTP_URL`:** gửi thử một email tới địa chỉ chủ app chỉ định, sau khi họ đồng ý. Mở link trên điện thoại, đặt lại mật khẩu, đăng nhập được.

---

# Giai đoạn 2: App gọn lại

### Task 6: [app] Ẩn và bỏ

**Files:**
- Create: `src/lib/features.ts`
- Modify: `src/app/add.tsx`, `src/app/(tabs)/more.tsx`, `src/app/(tabs)/index.tsx`, `src/app/(tabs)/diary.tsx`, `src/app/(tabs)/progress.tsx`, `src/app/food/search.tsx`, `src/features/food/log-food-library.tsx`, `src/app/profile/health.tsx`, `src/app/_layout.tsx`, `src/features/notifications/runtime.tsx`
- Delete: `src/app/notifications.tsx`, `src/features/notifications/api.ts` và test của chúng
- Test: `src/lib/__tests__/features.test.tsx`, `src/lib/__tests__/local-backend.test.ts:130` (bỏ phần thông báo), và test sẵn có của các màn hình trên

**Interfaces — Produces:** `features = { cooking: false, exercise: false, nutrientFilters: false } as const`.

- [ ] **Step 1: Viết test hỏng**
  - Màn hình Thêm, Thêm nữa, tìm món, Hồ sơ sức khoẻ, Dashboard, Diary: không có chữ hay nút mở công thức, ảnh nguyên liệu, pantry, tập luyện, bộ lọc chất, chia calo theo bữa, chuông thông báo, công tắc "Community".
  - Mở `/pantry`, `/recipes`, `/recipes/photo`, `/exercise` bằng link hoặc thông báo cũ → về màn hình đầu, không lỗi.
  - `RecipeJobProvider` không gọi API khi `cooking` là `false`.
  - Calo vận động từ web khác 0 → phần còn lại vẫn có dòng "Burned" để số khớp; bằng 0 → không có dòng đó.
- [ ] **Step 2:** Chạy `npx jest src`, thấy FAIL; viết; chạy lại cùng `npm run typecheck`, `npm run lint`, thấy PASS. Các route `pantry`, `recipes/*` và `exercise/*` đặt trong `Stack.Protected` với cờ tương ứng.
- [ ] **Step 3:** `git commit -m "feat(app): hide cooking, exercise and filters, drop inbox and community"`

### Task 7: [app] Bữa theo giờ, giờ nhắc tự chọn

**Files:**
- Create: `src/features/diary/meal-for-time.ts`, `src/features/notifications/reminder-settings.ts`
- Modify: `src/app/add.tsx:26`, `src/app/(tabs)/index.tsx:114`, `src/app/food/quick.tsx:18`, `src/app/food/search.tsx:44`, `src/features/notifications/reminders.ts`, `native.ts`, `runtime.tsx`
- Test: `src/features/diary/__tests__/meal-for-time.test.ts`, `src/features/notifications/__tests__/reminders.test.ts`, `reminder-settings.test.ts`

**Interfaces — Produces:**
- `mealForTime(now: Date): Meal`. Kế hoạch quét nhãn (Task 10) định đặt hàm này trong `labels/portions.ts`; khi làm task đó thì import từ đây.
- `type ReminderSettings = { enabled: boolean; hour: number; minute: number }`; `useReminder(): { settings: ReminderSettings; ready: boolean; save(next: ReminderSettings): Promise<'saved' | 'denied'> }`; mặc định `{ enabled: false, hour: 20, minute: 0 }`.
- `reconcileMealReminders(now: Date, scheduled: ScheduledMeal[], settings: ReminderSettings)`

- [ ] **Step 1: Viết test hỏng**
  - `mealForTime`: 05:00, 10:59 → breakfast; 11:00, 14:59 → lunch; 17:00, 21:59 → dinner; 15:00, 22:00, 04:59 → snack. Bốn chỗ mở bữa dùng hàm này khi không có `meal`; có `meal` thì giữ.
  - Nhắc: tắt → xoá mọi lịch, kể cả lịch 0:00 của bản cũ, không thêm gì. Bật 20:00, bây giờ 19:00 → lịch đầu là hôm nay; bây giờ 21:00 → ngày mai. Đổi giờ → lịch cũ bị xoá hết. Luôn 6 lịch.
  - Đăng nhập không còn tự hỏi quyền thông báo; chỉ hỏi khi bật. Từ chối quyền → `denied`, công tắc vẫn tắt.
- [ ] **Step 2:** Chạy `npx jest src/features/diary src/features/notifications src/features/food`, thấy FAIL; viết, lưu cài đặt trong `AsyncStorage` khoá `meal-reminder`; chạy lại cùng `npm run typecheck`, `npm run lint`, thấy PASS.
- [ ] **Step 3:** `git commit -m "feat(app): pick the meal by time and let people set the reminder"`

### Task 8: [app] Màn hình "Hôm nay"

**Files:**
- Create: `src/features/diary/today-copy.ts`, `src/features/diary/water-row.tsx`, `src/features/nutrition/salt.ts`
- Modify: `src/app/(tabs)/index.tsx` (viết lại), `src/app/(tabs)/_layout.tsx`, `src/features/diary/api.ts`, `src/features/notifications/runtime.tsx`, `src/app/water.tsx`
- Delete: `src/app/(tabs)/diary.tsx`
- Test: `src/features/diary/__tests__/today.test.tsx` thay cho `dashboard-ui.test.tsx`; `src/features/nutrition/__tests__/salt.test.ts`

**Interfaces — Produces:** `saltG(sodiumMg: number): number`; `todayCopy: Record<LabelLanguage, TodayCopy>`; tab còn "Hôm nay", nút Thêm, "Tuần này", "Thêm nữa".

```
‹  Hôm nay · CN 27/12  ›
1.240 / 2.000 kcal        còn 760 kcal
Đạm 48/100 g · Béo 30/60 g · Bột đường 160/220 g
Muối 5,2 g · mức nên dưới 7,5 g
[ thẻ lời khuyên, nếu đã có ]
Bữa sáng   Cơm nắm cá hồi · 180 kcal
           + Thêm
Bữa trưa … Bữa tối … Bữa phụ …
Nước  600 / 2.000 ml              [+200 ml]
Ghi chú
```

- [ ] **Step 1: Viết test hỏng**
  - Đủ các số trên từ dữ liệu giả, ở cả ba thứ tiếng; `todayCopy` không thiếu khoá nào. `saltG(2047)` là 5,2.
  - Vượt năng lượng → hiện "vượt 120 kcal", không hiện số âm. Muối chỉ đổi màu khi vượt. Chưa có mức → chỉ hiện số đã ăn.
  - Lùi về hôm qua: số, món và nút Thêm đều theo ngày đó; thẻ lời khuyên chỉ hiện ở hôm nay.
  - Đang ở hôm nay, sang ngày mới rồi mở lại app → chuyển sang ngày mới. Đang xem một ngày khác → giữ nguyên. Ghi món luôn vào ngày đang hiện.
  - "+200 ml" gọi `add(200, ngày đang xem)`; đang lưu thì nút tắt. Bấm vào dòng nước mở lịch sử nước.
  - Không còn nút hoàn thành ngày; ghi chú sửa được cả khi ngày đã đánh dấu hoàn thành từ bản cũ.
  - Mất mạng → có câu lỗi và nút thử lại, các số đã tải vẫn còn.
  - Bấm thông báo nhắc bữa → mở "Hôm nay".
- [ ] **Step 2:** Chạy `npx jest src`, thấy FAIL. Viết: năng lượng, món, ghi chú lấy từ `getDiary(date)`; mức muối và phần còn lại từ `getDashboard(date)`. Giữ `<AdviceCard />` nếu đã có. Chạy lại cùng `npm run typecheck`, `npm run lint`, thấy PASS.
- [ ] **Step 3:** `git commit -m "feat(app): merge dashboard and diary into Today"`

### Task 9: [app] Sửa món, ăn lại, chép hôm qua

**Files:**
- Create: `src/features/diary/entry-sheet.tsx`
- Modify: `src/features/diary/api.ts`, `src/app/(tabs)/index.tsx`, `src/app/food/search.tsx`
- Test: `src/features/diary/__tests__/entry-sheet.test.tsx`, `eat-again.test.tsx`, `src/features/food/__tests__/log-food-ui.test.tsx`

**Interfaces:**
- Consumes: Task 2.
- Produces: `updateEntry(id, { meal?, numberOfServings?, servingSize? })`, `copyEntries({ ids, date, meal?, requestId })`, `recentEntries(date): Promise<RecentEntry[]>` với `RecentEntry = { id: number; name: string; calories: number; saltG: number; amount: string }`.

- [ ] **Step 1: Viết test hỏng**
  - Bấm một món → bảng có số phần, bữa, Lưu, Xoá. Gõ `1,5` → gửi 1.5; `0`, trống, `abc` → nút Lưu tắt. Hiện trước năng lượng và muối mới. Lưu lỗi → bảng còn mở, số còn nguyên.
  - Đổi bữa → món chuyển sang bữa mới sau khi lưu.
  - "Ăn lại" ở màn hình tìm món: tối đa 20 món khác nhau trong 30 ngày, món mới nhất trước, gồm cả món ghi nhanh và món đã quét, có lượng lần trước. Một chạm là ghi vào ngày và bữa đang chọn.
  - "Chép bữa này từ hôm qua" chỉ hiện khi bữa đang trống và hôm qua có món.
  - Bấm đúp → một `requestId`, một lời gọi. Thử lại sau lỗi mạng → **cùng** `requestId`. Lần bấm mới sau khi thành công → `requestId` mới.
- [ ] **Step 2:** Chạy `npx jest src/features/diary src/features/food`, thấy FAIL; viết; chạy lại cùng `npm run typecheck`, `npm run lint`, thấy PASS. "Ăn lại" thay cho năm món gần đây và khoảng ngày của nó.
- [ ] **Step 3:** `git commit -m "feat(diary): edit entries, eat again and copy yesterday"`

### Task 10: [app] Hồ sơ gộp

**Files:**
- Create: `src/features/profile/body-section.tsx`, `health-section.tsx`, `goal-section.tsx`, `reminder-section.tsx`, `profile-copy.ts`
- Modify: `src/app/profile/index.tsx`, `src/features/profile/api.ts`, `src/features/account/api.ts`, `src/features/account/onboarding.ts`, `src/app/(tabs)/more.tsx`, `src/app/_layout.tsx`
- Delete: `src/app/profile/goal.tsx`, `src/app/profile/health.tsx`
- Test: `src/features/profile/__tests__/profile-screen.test.tsx`; chuyển các test của `health-profile.test.tsx` sang đây

**Interfaces:**
- Consumes: Task 3, `useReminder` (Task 7).
- Produces: `mainGoals = ['weight_loss', 'maintenance', 'weight_gain', 'muscle_gain'] as const`; `updateGoal(goalType, targetCalories?: number)`; `HealthProfilePatch` thêm `activityLevel`, `goalWeightKg`.

- [ ] **Step 1: Viết test hỏng**
  - Sửa được: tuổi, giới tính, chiều cao, mức vận động, cân nặng mục tiêu, bệnh, dị ứng, mục tiêu, calo, giờ nhắc. Mỗi phần lưu riêng và chỉ gửi trường đã đổi.
  - Calo: "Để app tính" hoặc "Tự đặt" từ 1.200 tới 4.000; `1199` → báo lỗi, không gửi. Đổi mục tiêu khi đang tự đặt → gửi kèm calo tự đặt.
  - Mục tiêu cũ `plan_meals` → hiện là lựa chọn thứ năm đang chọn; lưu phần khác không gửi mục tiêu.
  - Chọn bệnh thận hoặc tuyến giáp → hiện câu "App không có mức riêng cho bệnh này. Hãy hỏi bác sĩ."
  - Rời màn hình khi có số chưa lưu → hỏi trước.
  - Các mức dinh dưỡng hiện gọn: năng lượng, đạm, béo, bột đường, muối (g); còn lại sau nút "Xem thêm".
- [ ] **Step 2:** Chạy `npx jest src/features/profile src/features/account`, thấy FAIL; viết; chạy lại cùng `npm run typecheck`, `npm run lint`, thấy PASS. Nếu kế hoạch quét nhãn hoặc AI tư vấn đã thêm ngôn ngữ và công tắc vào Hồ sơ thì giữ chúng.
- [ ] **Step 3:** `git commit -m "feat(profile): edit body, health and goals in one place"`

### Task 11: [app] Bắt đầu nhanh hơn

**Files:** Modify `src/app/onboarding.tsx`, `src/features/account/onboarding.ts`; Create `src/features/account/onboarding-copy.ts`; Test `src/features/account/__tests__/onboarding.test.tsx`

- [ ] **Step 1: Viết test hỏng**
  - Đúng năm bước: (1) tên và mục tiêu, bốn lựa chọn; (2) giới tính, tuổi, chiều cao, cân nặng, cân nặng mục tiêu; (3) mức vận động; (4) dị ứng và bệnh; (5) kết quả. Ba thứ tiếng.
  - Không hỏi tần suất lên thực đơn và không gửi `mealFrequency`.
  - Bước 3 ghi "Tính cả tập luyện", vì calo tập không còn được cộng riêng.
  - Bước 4 nói rõ "App không thay cho bác sĩ" và có lựa chọn "Không có". Bỏ trống không bị hiểu là "không có": phải chọn một trong hai.
  - Dưới 18 tuổi → bước 5 không hiện mục tiêu giảm cân; đang chọn giảm cân thì chuyển thành giữ cân và nói lý do.
  - Đang có bản nháp dở từ bản cũ → mở lại không mất số đã nhập. Lưu lỗi ở lời gọi thứ hai → bấm lại lưu được, không mất gì.
- [ ] **Step 2:** Chạy `npx jest src/features/account`, thấy FAIL; viết; chạy lại cùng `npm run typecheck`, `npm run lint`, thấy PASS.
- [ ] **Step 3:** `git commit -m "feat(onboarding): cut setup to five steps"`

### Task 12: [app] Món của tôi, ghi nhanh, chi tiết dinh dưỡng, cân nặng

**Files:**
- Modify: `src/features/food/log-food-library.tsx`, `src/app/food/search.tsx`, `src/app/food/my.tsx`, `src/app/food/quick.tsx`, `src/features/food/api.ts:5,72`, `src/app/nutrition.tsx`, `src/features/nutrition/fields.ts`, `src/app/weight/form.tsx`
- Test: `log-food-ui.test.tsx`, `src/features/food/__tests__/quick-add.test.tsx`, `nutrition-ui.test.tsx`, `src/features/progress/__tests__/weight-form.test.tsx`

**Interfaces — Produces:** `logFoodTabs = ['All', 'Mine']`; `mainNutrients: readonly NutrientKey[]` = năng lượng, đạm, béo, bột đường, muối, đường, chất béo bão hoà, chất xơ.

- [ ] **Step 1: Viết test hỏng**
  - Tab "Mine" có cả món và bữa đã lưu, tìm chung một ô, mỗi loại có nhãn riêng; tạo, sửa, xoá, ghi vào nhật ký như trước.
  - Tạo món: tám ô chính nhìn thấy ngay, còn lại sau "More nutrients". Ô để trống không bị gửi thành 0. Muối nhập bằng gam: `1,1` → `sodiumMg` 433.
  - Ghi nhanh có tên (không bắt buộc) và muối (g). Tên trống → server dùng "Quick add". Muối trống → không gửi `sodiumMg`.
  - Chi tiết dinh dưỡng: tám chất chính, "Show all" mở phần còn lại; file CSV vẫn đủ mọi chất.
  - Cân nặng: một ô nhập, mặc định bây giờ; ngày và ảnh sau "More". Sửa lần cân cũ giữ nguyên ngày và ảnh.
- [ ] **Step 2:** Chạy `npx jest src/features`, thấy FAIL; viết; chạy lại cùng `npm run typecheck`, `npm run lint`, thấy PASS. Nếu server từ chối món thiếu chất, gửi `null` cho chất đó; nếu vẫn bị từ chối, báo lại trong phần kết quả chứ không gửi 0.
- [ ] **Step 3:** `git commit -m "feat(food): simplify my foods, quick add and nutrition detail"`

### Task 13: [app] Tuần này và tài khoản

**Files:**
- Create: `src/features/progress/week.ts`, `src/features/progress/week-copy.ts`
- Modify: `src/app/(tabs)/progress.tsx`, `src/features/progress/api.ts`, `src/app/(tabs)/more.tsx`, `src/app/(auth)/recover.tsx`, `src/features/account/api.ts`
- Test: `src/features/progress/__tests__/week.test.ts`, `week-screen.test.tsx`, `src/features/account/__tests__/recovery-ui.test.tsx`

**Interfaces:**
- Consumes: Task 1, 4, 5.
- Produces: `weekSummary(days: TrendDay[], todayKey: string): { loggedDays: number; averageCalories: number | null; averageSaltG: number | null; weightChangeKg: number | null }`.

- [ ] **Step 1: Viết test hỏng**
  - Trung bình chỉ tính trên ngày có món, trong 7 ngày trước hôm nay. Không ngày nào có món → `null`, màn hình mời ghi bữa đầu tiên, không hiện 0.
  - Ba ngày 1.800, 2.000, 2.200 kcal → 2.000 và "3 trên 7 ngày có ghi". Muối và năng lượng kèm "ít nhất". Một lần cân → không có thay đổi cân nặng.
  - Không còn "Adherence", chuỗi ngày hay lời nhận xét chấm điểm. Còn biểu đồ năng lượng, muối, cân nặng; danh sách cân nặng vẫn sửa được.
  - Xoá tài khoản: hộp hỏi liệt kê nhật ký, cân nặng, hồ sơ sức khoẻ, ảnh và nói không khôi phục được; phải bấm hai lần; xong thì về màn hình đăng nhập và xoá dữ liệu React Query cùng cài đặt nhắc.
  - Quên mật khẩu: không có `resetToken` → "Nếu email này có tài khoản, bạn sẽ nhận được mã trong vài phút" kèm ô nhập mã; mở từ link thì mã được điền sẵn; mã hết hạn → nút gửi lại.
- [ ] **Step 2:** Chạy `npx jest src/features/progress src/features/account`, thấy FAIL; viết; chạy lại cùng `npm run typecheck`, `npm run lint`, thấy PASS.
- [ ] **Step 3:** `git commit -m "feat(app): weekly summary and honest account screens"`

### Task 14: Kiểm tra toàn bộ

- [ ] **Step 1:** Toàn bộ test, kiểm kiểu và lint ở server và app. Mong đợi: tất cả qua.
- [ ] **Step 2:** Khởi động server hai lần trên Postgres dùng tạm, lần hai không `synchronize`; gọi HTTP: sửa, chép, hồ sơ, xoá tài khoản, quên mật khẩu với hộp thư giả. Chạy test của `calorie-counter-web` để chắc web không hỏng.
- [ ] **Step 3: Trên điện thoại thật**, tiếng Việt và tiếng Nhật: cài đè lên bản cũ đang có lịch nhắc 0:00; tài khoản mới từ đầu tới món đầu tiên, đo thời gian; ăn lại một món dưới 5 giây; sửa, chép, đổi hồ sơ; xoá một tài khoản thử.
- [ ] **Step 4:** Chủ app duyệt chữ tiếng Việt. Ghi lại rằng chữ tiếng Nhật còn chờ người thạo tiếng Nhật.
