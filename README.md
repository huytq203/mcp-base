# base-wework-mcp

MCP server cho **Base Wework** (wework.base.vn): mỗi người đăng nhập bằng tài
khoản Base của chính mình, rồi để Claude xem, tạo, sửa, đánh dấu xong và xoá
task.

> Base chỉ cho tài khoản Owner tạo token Public API, và token đó gắn với cả công
> ty. Vì vậy MCP này dùng API nội bộ mà chính web wework.base.vn gọi
> (`POST https://wework.base.vn/ajax/api/...`), xác thực bằng phiên đăng nhập
> của từng người. Đây không phải API công khai: Base đổi web thì có thể phải sửa
> lại.

## Cài đặt (mỗi người làm một lần)

Cần Node.js 20 trở lên và Google Chrome.

**Cài nhanh từ file zip (macOS/Linux):** giải nén rồi chạy

```bash
cd base-wework-mcp
./install.sh
```

Script cài thư viện, mở Chrome để bạn đăng nhập Base, rồi đăng ký MCP vào Claude
Code (nếu máy có lệnh `claude`).

**Cài tay (mọi hệ điều hành):** file zip đã có sẵn `dist/` nên không cần build.

```bash
cd base-wework-mcp
npm install --omit=dev
node dist/index.js login
```

Cài từ mã nguồn (git) thì chạy `npm install` rồi `npm run build` trước khi
login.

Lệnh `login` mở một cửa sổ Chrome riêng. Bạn tự đăng nhập Base trong cửa sổ đó
(mật khẩu, 2FA hay Google đều được). Khi trang Wework tải xong, cửa sổ tự đóng.
MCP không đọc mật khẩu: nó chỉ lưu giá trị phiên mà web Wework dùng.

Thêm vào Claude Code (đổi đường dẫn cho đúng máy):

```bash
claude mcp add base-wework --scope user -- node /đường/dẫn/base-wework-mcp/dist/index.js
```

Claude Desktop: thêm vào `claude_desktop_config.json`

```json
{
  "mcpServers": {
    "base-wework": {
      "command": "node",
      "args": ["/đường/dẫn/base-wework-mcp/dist/index.js"]
    }
  }
}
```

## Tool

| Tool                       | Việc                                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------- |
| `base_login`               | Mở Chrome để đăng nhập (hoặc đăng nhập lại khi hết phiên)                                           |
| `base_logout`              | Xoá phiên trên máy; `forget_browser` xoá luôn cookie                                                |
| `base_whoami`              | Tài khoản đang dùng, kiểm tra phiên còn sống                                                        |
| `base_list_projects`       | Dự án mình tham gia, kèm ID và nhóm công việc                                                       |
| `base_list_my_tasks`       | Việc của tôi theo vai trò, lọc theo thời hạn (`due`) và trạng thái (`status`: todo / review / done) |
| `base_list_project_tasks`  | Task của dự án, lọc theo nhóm, người thực hiện, từ khoá, trạng thái (`status`)                      |
| `base_get_task`            | Chi tiết task: mô tả, kết quả, checklist, subtask                                                   |
| `base_create_task`         | Tạo task hoặc subtask, giao người, đặt thời hạn                                                     |
| `base_update_task`         | Sửa tên, mô tả, người làm, nhóm, khẩn cấp, quan trọng, bắt đầu, hạn                                 |
| `base_set_task_status`     | Đánh dấu xong hoặc mở lại                                                                           |
| `base_delete_task`         | Xoá task (không hoàn tác được)                                                                      |
| `base_update_task_result`  | Ghi ô "Kết quả công việc"                                                                           |
| `base_list_comments`       | Bình luận của task                                                                                  |
| `base_add_comment`         | Thêm bình luận, đính kèm tối đa 5 tệp hoặc ảnh                                                      |
| `base_edit_comment`        | Sửa bình luận                                                                                       |
| `base_delete_comment`      | Xoá bình luận (không hoàn tác được)                                                                 |
| `base_add_followers`       | Thêm người theo dõi theo username                                                                   |
| `base_follow_task`         | Mình theo dõi hoặc bỏ theo dõi task                                                                 |
| `base_add_checklist`       | Tạo checklist, kèm các mục                                                                          |
| `base_add_checklist_items` | Thêm mục vào checklist có sẵn                                                                       |
| `base_set_checklist_item`  | Tick hoặc bỏ tick một mục                                                                           |
| `base_delete_checklist`    | Xoá một mục hoặc cả checklist                                                                       |

Thời hạn và thời gian bắt đầu nhập theo giờ Việt Nam: `dd/MM/yyyy` hoặc
`dd/MM/yyyy HH:mm`. Thiếu giờ thì thời hạn lấy 23:59, thời gian bắt đầu lấy
08:00. Dự án nào không bật "thời hạn có giờ" thì Base luôn lưu 23:59.

## Dòng lệnh

```bash
node dist/index.js login                   # đăng nhập
node dist/index.js whoami                  # đang dùng tài khoản nào
node dist/index.js logout --forget-browser # đăng xuất hẳn
```

## Bảo mật

- Phiên lưu ở `~/.config/base-wework-mcp/session.json` (quyền 600, thư mục 700).
  Ai có file này là dùng được tài khoản Base của bạn: không gửi, không commit.
- Hồ sơ Chrome riêng của MCP ở `~/.config/base-wework-mcp/browser-profile`, giúp
  lần đăng nhập sau gần như tự động. Muốn xoá hẳn: `logout --forget-browser`.
- Đổi thư mục lưu bằng biến `BASE_WEWORK_HOME`; Chrome ở chỗ lạ thì đặt
  `BASE_WEWORK_CHROME`.
- Mọi thao tác chạy đúng quyền của tài khoản đã đăng nhập: không xem hay sửa
  được dự án mà người đó không có quyền.

## Phát triển

```bash
npm run build   # tsc → dist/
npm test        # build rồi chạy test hàm thuần (deadline, mô tả, định dạng)
```

Ghi chú API đã dò được:

- Mọi request: `POST /ajax/<endpoint>`, body form-urlencoded kèm `__code`,
  `__sessionid`, `__otp` (không cần cookie). Phiên sai thì Base trả chữ
  `Invalid session`.
- `api/task/edit` ghi đè mọi trường nó nhận: bỏ `content` là mất mô tả. Mô tả
  gửi dạng `dòng<br>dòng`, Base tự bọc `<p>`; gửi nguyên HTML đã lưu sẽ bị bọc
  đôi.
- Thời hạn: `api/task/fix` với `key=deadline`, `deadline-date=dd/MM/yyyy`,
  `deadline-time=HH:mm`; xoá bằng `key=deadline.remove`.
- `api/task/fix` còn nhận `key=important` (`value` 0/1), `key=starttime`
  (`starttime-date`, `starttime-time`) và `key=starttime.remove`. Khoá lạ vẫn
  trả `code=1` mà không đổi gì, nên phải đọc lại task để chắc.
- Kết quả: `api/task/update.result` với `id`, `hid`, `token`, `content`.
- Đính tệp vào bình luận: gửi `api/comment/post` dạng multipart, tệp ở `file-0`,
  `file-1`… kèm `dnd` là số tệp (tối đa 5 tệp, 50 MB mỗi tệp).
- Node phải ưu tiên IPv4 (`dns.setDefaultResultOrder('ipv4first')`): Base có bản
  ghi IPv6, mạng không đi được IPv6 thì fetch treo 10 giây rồi báo
  `fetch failed`.
- Bình luận: `api/comment/load|post|edit|remove`, xác thực bằng `hid` + `token`
  (của task khi tải và gửi, của bình luận khi sửa và xoá).
- Người theo dõi: `api/task/add.multi.followers` (`name="@a @b"`, `flag=1`); tự
  theo dõi hoặc bỏ: `api/task/action` với `action=follow`, `user_id`, `flag`.
  Base không trả `user_id` của người khác, nên chưa bỏ theo dõi hộ người khác
  được.
- Checklist: `api/checklist/list.create` (`checklist_name`), `add`, `toggle`,
  `remove` (`checklist`, `todo`), `list.remove`. Mục mới luôn được chèn lên đầu.
- Base trả lỗi dạng mã số trần: `1002` (không có quyền vào dự án), `998` (không
  tìm thấy hoặc thiếu tham số).
