# COMMITS.md — Luật commit

> Mục tiêu: lịch sử git đọc được, mỗi commit là **một thay đổi có nghĩa**, có thể revert
> độc lập. Áp dụng cho cả người và agent.

## 1. Một task = một commit

- Mỗi task trong `BACKLOG.md` tương ứng **đúng 1 commit** (trừ khi task quá lớn thì chia
  commit nhỏ theo lớp: `test` → `feat` → `docs`, nhưng mỗi commit vẫn phải tự đứng được).
- Không gộp nhiều task không liên quan vào một commit.
- Không commit file rác: `.tmp/`, `db/*.sqlite`, `assets/models/*`, `vendor/`, log.

## 2. Định dạng message (Conventional Commits)

```
<type>(<scope>): <mô tả ngắn, tiếng Việt hoặc tiếng Anh>

<body: vì sao, ảnh hưởng gì — tùy chọn>
<footer: refs task — tùy chọn>
```

`type` hợp lệ:

| type | Dùng khi |
|------|----------|
| `feat` | Thêm tính năng |
| `fix` | Sửa bug |
| `refactor` | Đổi cấu trúc, không đổi hành vi |
| `test` | Thêm/sửa test |
| `docs` | Chỉ tài liệu |
| `chore` | Build, deps, config, script |
| `perf` | Tối ưu hiệu năng |

`scope` gợi ý: `server`, `web`, `queue`, `llm`, `harness`, `models`, `docs`.

Ví dụ:

```
feat(queue): hàng đợi job tuần tự + hủy job qua AbortSignal
fix(generation): không lưu chapter rỗng khi ghi DB thất bại
test(queue): thêm test hủy job đang chờ và đang chạy
docs(harness): chuẩn hóa luật test và luật commit
```

## 3. Trước khi commit (bắt buộc)

```powershell
npm run verify     # typecheck + test + build
# hoặc nếu chỉ sửa docs:
npm run typecheck
```

- Hook `pre-commit` chạy typecheck + test (xem `.githooks/`).
- Hook `commit-msg` kiểm tra định dạng message.
- Cài hook một lần: `make hooks` (hoặc `scripts/install-git-hooks.ps1`).

## 4. Nội dung commit

- **Không** commit secret, token, đường dẫn tuyệt đối ngoài repo.
- **Không** commit model/binary (đã khai báo `require.txt` + gitignore).
- Nếu thêm dependency npm: phải cập nhật `package-lock.json` (không sửa tay) và ghi lý do
  trong body. Nếu không thể regenerate lock → **không thêm dependency**, dùng built-in.

## 5. Push

- Push lên `origin/main` sau khi verify PASS.
- **Không** force-push, không sửa lịch sử, không xóa commit.
- Nếu hook fail: sửa code rồi commit lại, **không** dùng `--no-verify` (trừ khi người dùng
  yêu cầu rõ ràng và ghi lý do vào log).
