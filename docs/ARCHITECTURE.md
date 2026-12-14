# Superpages 系統架構文件

## 1. 系統總覽 (System Overview)
Superpages 是一個全端 (Full-stack) 網頁應用程式，專門用於管理自動化排程、推播訊息以及監控系統狀態。
前端採用 React，後端使用 Flask (Python)，並整合 PostgreSQL 資料庫與 Socket.IO 以實現即時通訊功能。

## 2. 核心技術與框架
- **前端 (Frontend)**
  - **核心框架**: React
  - **路由管理**: React Router
  - **狀態管理**: React Context (`AuthContext`) 與元件內部狀態 (Local State)
  - **UI 元件**: 客製化 CSS 樣式元件，並使用 `lucide-react` 提供圖示支援。
- **後端 (Backend)**
  - **核心框架**: Flask (Python)
  - **資料庫 ORM**: SQLAlchemy (主要處理 User, Page 等中繼資料)，業務邏輯資料則直接使用 `psycopg2` 操作。
  - **身分驗證**: Google OAuth 結合 JWT (JSON Web Token)。
  - **即時通訊**: Flask-SocketIO (以 Client 模式觸發外部機器人)。
  - **背景任務**: 使用 Python 的 `threading` 執行定時排程檢查 (`cron_scheduler_processor`)。

## 3. 資料庫設計 (Key Database Schema)
主要使用 PostgreSQL 儲存業務與設定資料：
- **`projects`**: 儲存自動化專案定義 (如：開始/結束時間、啟用狀態、配置等)。
- **`project_schedules`**: 定義專案內的不同階段 (Steps) 與對應發送的訊息設定。
- **`cron_table`**: 紀錄自動化旅程任務與系統排程任務。`message_content` 全面採用 Python 函式語法（自動旅程填入 `get_out(qa('<tag>'))`；系統群發以 `user_id = 'yzuadmin'` 填入 `sys.bmcast(m, qa('<tag>'), ...)` 結合 `dboperation.g_opr` 於推播當下即時篩選名單）。
- **`qa_bank`**: 儲存複雜結構的訊息 (例如：Flex Message, 圖片等)，並透過 `QA|` 前綴標籤供系統引用。
- **`users`**: 系統管理員及已授權的使用者清單。
- **`OAConfig`**: 系統管理的多個不同官方帳號 (Official Accounts) 配置參數。

## 4. 核心系統模組
### 4.1 自動化排程引擎 (Scheduled Event Management)
排程機制完全由 `projects` 與 `cron_table` 驅動，底層回訊引擎 (`Line-Bot-Main`) 由 `sensors/cronjobs.py` 的 `run_cron_tasks` 透過 `smart_eval` 安全環境直接執行 `cron_table.message_content` 中的 Python 函式：
1. **背景輪詢 (Polling)**：Superpages 每分鐘發送 `check_cron_table` 事件，`Line-Bot-Main` 每分鐘喚醒一次。
2. **篩選任務 (Selection)**：查詢 `cron_table` 中狀態為 `active` 且 `push_time` 早於或等於當前時間的紀錄。
3. **函式化執行 (Execution)**：
   - **系統群發 (`user_id == 'yzuadmin'`)**：直接執行 `sys.bmcast(m, qa('<tag>'), dboperation.g_opr(m, ...))`，在推播當下動態查詢受眾名單並發送。
   - **個人旅程 (`user_id != 'yzuadmin'`)**：執行 `get_out(qa('<tag>'))` 取得 QA 訊息，透過 `send_message` 送出給該用戶並記錄歷史與專案統計。
4. **任務清理與推進 (Advancement)**：單次任務執行後自 `cron_table` 刪除；若為旅程最後步驟則更新用戶狀態為 `completed`。

### 4.2 圖文選單管理 (Rich Menu Management)
- 透過視覺化編輯器進行圖文選單的創建與修改。
- 支援多種動作：`message`, `uri`, `postback`, `richmenuswitch`。
- **LIFF 標籤追蹤**：支援在「開啟連結」動作中設定標籤，系統會自動生成 LIFF 代理連結 (Proxy URL)，在跳轉前先透過 WebSocket 標記用戶，以利後續客群分析。
- **多租戶 metadata 資料表與 ui_uuid 整合**：圖文選單的排程中繼資料 (Metadata) 以 `rich_menu_metadata:{appname}` 命名，與系統其他業務表格命名規範一致。存取由 `endpoints/richmenu.py` 的 `get_t()` 函數動態解析。系統統一使用持久的 `ui_uuid` 作為圖文選單之關聯與切換依據（例如在 Flex 訊息按鈕與關鍵字回覆規則中），避免 LINE 端重置選單導致 `richMenuId` 變更而失效。後端 API 會自動在圖文選單列表中動態對照並注入 `ui_uuid`。
- **雙重刪除通道與相依性保護**：
  - 提供 `/api/richmenu/metadata/<id>`（系統納管元資料之完整選單）與 `/api/richmenu/<richMenuId>`（純 LINE 選單）雙刪除通道。
  - 均整合 `check_and_clear_dependencies` 檢查相依性（關鍵字回覆、受眾標籤、自動旅程等），並透過局部匯入 `db_utils.get_db_connection()` 取得 OA 資料庫連線，搭配模組內部封裝之 `get_tenant_conn()` 確保租戶連線安全切換與清理。相依性查詢嚴格依循租戶資料表關聯主鍵（如 `projects.project_id`），保證關聯校驗無例外中斷。
- **編輯器多選單群組與安全防呆容錯架構**：
  - 前端編輯器（`RichMenu.jsx`）支援多頁籤選單群組編輯，並於載入草稿或歷史已發佈選單時實施雙層防呆注入（對 `size` 與 `areas` 提供標準預設 fallback），確保即使底層中繼資料欄位缺損亦不會導致 React 組件渲染崩潰；離開編輯視圖（`handleBackToList`）時同步重置 `currentGroup`、`backgroundImage` 與 `selectedAreaIndex`，確保再次進入同一張選單編輯時正確觸發底圖載入。
  - **熱更新遷移等待與輪詢同步**：當已發佈選單執行「先建後刪」熱更新替換時，前端記錄所有被替換的 `oldRichMenuIds`，切回列表頁後隱藏卡片並顯示全螢幕圓圈旋轉進度遮罩以防誤觸；背景每 1.5 秒以 `_bypassCache: true` 輪詢 LINE 選單列表，待所有舊 ID 確實刪除後（並附 30 秒逾時保護與卸載清理）再一次性刷新顯示最新列表，消除無需手動 F5 之時間差殘影。發佈確認彈窗（`handleOpenPublishModal`）同步對齊無縫熱更新能力，首次發佈提示已更新為「確認要發布至 LINE 嗎？」，移除舊版鎖定不可編輯說明。
- **預設選單動態對照機制**：解決資料庫中狀態可能因排程切換或手動取消而與 LINE 伺服器不同步的問題，前端不再單純依賴 metadata 中的 `'default'` 狀態，而是直接將選單 ID 與 LINE 當前實際生效的預設選單 ID 集合進行比對，從而精確顯示「預設」徽章。
- **預設選單動態對照機制**：解決資料庫中狀態可能因排程切換或手動取消而與 LINE 伺服器不同步的問題，前端不再單純依賴 metadata 中的 `'default'` 狀態，而是直接將選單 ID 與 LINE 當前實際生效的預設選單 ID 集合進行比對，從而精確顯示「預設」徽章。
- **定時排程同步引擎（`rich_menu_scheduler_processor`）**：背景任務每 60 秒執行一次，以 OAConfig 為單位，對每個 App 執行「最佳有效選單計算」—在同一時間點找出唯一應生效的選單，與 LINE 伺服器的實際預設選單 ID 進行比對後，才做出最小化的 Link/Unlink 動作，避免競態衝突。
- **雙記憶體快取加速 (Double Memory Caching)**：
  - **前端快取**：於 `RichMenu.jsx` 使用模組全域級別的 `frontendImageCache` 對下載的 Blob Object URL 進行永續儲存。大幅減少不必要的重複 API 查詢與瀏覽器記憶體解碼，切換視圖及渲染速度達到 0ms 的響應效率。
  - **後端快取**：於 `endpoints/richmenu.py` 引入全域 `_IMAGE_CACHE` 記憶體字典。當用戶端向 Flask 請求 LINE 圖片資源時，後端不再每次請求都經由慢速的國際網路向日本 LINE API 發起下載，而是直接由記憶體快取以微秒級速度回傳，並在進行選單刪除時精確同步清除快取，保證資料的一致性。

### 4.3 訊息與廣播中心 (Broadcast & Message Center)
- **訊息廣播**：支援針對所有用戶、特定標籤或特定 ID 名單發送訊息，支援最多 5 個 Bubble (支援文字、圖片、影片、Flex)。
- **訊息預覽**：後端會自動從 `QA_bank` 中提取並解析訊息摘要，前端亦內建 `JourneyPreview` 提供 Flex Message 即時預覽。
- **防禦性渲染 (Defensive Rendering)**：使用 Error Boundary 及可選串連 (Optional Chaining) 確保含有不完整舊資料時，UI 依然能穩定運行。
- **編輯器雙向綁定競態阻斷 (Bidirectional State Guard)**：
  - 在 `FlexMessageEditor` 的 auto-save 機制中引入 `lastSavedJso## 6. LIFF 問卷管理與防禦性更新機制
- **LIFF問卷防禦性編輯 (Defensive Survey Editing)**：
  - 為了解決編輯問卷時題目增刪改對歷史作答紀錄關聯的破壞性，系統實作了防禦性的 `PUT /api/liff-questionnaires/<survey_key>` API。
  - 對於前端提交具有 `id` 屬性的題目，系統會直接進行 `UPDATE` 以保留其在 `liff_questionnaire_questions` 資料表中的原生資料庫識別碼，保護歷史答案（Answers）的完整性。
  - 對於新增加的題目，系統進行 `INSERT`。
  - 對於從題目清單中移除 of the 舊題目，則進行 `DELETE`。
  - **編輯防護狀態**：在載入與儲存修改的異步處理期間，系統會將儲存狀態設為 `saving`。此時除顯示載入/儲存中的 Toast 提醒外，亦會限制「取消編輯」按鈕變為停用（disabled），防範非預期狀態重置與競態衝突。
- **Clipboard 複製防禦與 Fallback**：
  - 由於各瀏覽器及非安全環境（如非 HTTPS 網域）中對新版 `navigator.clipboard.writeText` 有嚴格的權限與焦點限制，前端 `copyText` 設計了 try-catch 架構與以 textarea 為主體的舊版 `document.execCommand('copy')` 雙層相容性機制，確保複製失敗時不影響建立流程的主狀態變更。
- **資料庫表格設計 (Survey Database Schema)**：
  LIFF 問卷模組採用多租戶結構（以 `app_id` 作為資料表字尾進行隔離），主要使用以下 5 個表格：
  1. `liff_questionnaires:{app_id}`：存放問卷主檔（包含 `survey_key`, `title`, `status`, `start_time`, `end_time`, `finish_message` 等，已廢除並移除無作用之 `liff_id` 欄位）。
  2. `liff_questionnaire_questions:{app_id}`：存放問卷的問題細節。
     - `options` (JSONB)：存放該題目單選/多選之所有可用選項。
     - `condition_detail` (TEXT)：限制詳情，依據 `condition_type` 紀錄特定的限制參數（例如字數限制的範圍 `"5,20"`）。
     - 其它欄位如：`content`、`answer_type`、`required`、`tags` 等。
  3. `liff_questionnaire_responses:{app_id}`：存放使用者的填寫紀錄主檔（記錄哪位 LINE 用戶 `line_user_id` 在何時 `submitted_at` 提交了哪份問卷，並包含 `display_name` 與 `picture_url`）。
  4. `liff_questionnaire_answers:{app_id}`：存放使用者的具體作答答案明細（每題的回答 `answer_value`，並與 questions 和 responses 關聯）。
  5. `Private_var:{app_id}`：用戶私有變數與標籤資料表。當使用者提交問卷且回答觸發標籤附加時，系統會在此表的 `tags` 欄位中合併寫入對應標籤，完成用戶畫像標籤化。
  6. `v_liff_questionnaire_results:{app_id}` (平面化 VIEW)：
     - 整合了 `responses`、`questionnaires`、`answers` 與 `questions` 四張表格。
     - 目的為讓開發者/管理員能在一張平面表中一目了然看見「哪位使用者、在什麼時間、填寫了哪一份問卷、回答了哪個問題、答案是什麼」，避免物理性合併表格導致一對多關係被破壞或難以做資料統計。
- **GitHub Pages 前端部署與移地開發架構 (GitHub Pages Deployment)**：
  - **移地開發與部署**：前端填寫網頁已完全從主專案的 `superpages/liff-questionnaire/` 目錄中移除，遷移至獨立儲存庫目錄 `liff_questionnaire/index.html`，以利獨立版本管理與 GitHub Pages 託管。
  - **自動帶入 API Origin 參數**：當管理者點擊「複製連結」時，前端 React 應用會自動解析當前 Axios `api.defaults.baseURL` 或瀏覽器環境的 API Root Origin，並將其作為 `backend` 參數附加至 LIFF URL。這使得 LINE 客戶端能動態識別並連線至正確的後端 API 位置。
  - **LIFF 優先初始化 (LINE App Crash Prevention)**：
    - 為了解決 LINE 內置瀏覽器因過早執行慢速 API 請求而逾時秒退的問題，網頁在 `window.onload` 時優先執行 `liff.init()`，初始化完成後才進行問卷詳情的載入。
    - 網頁具備健全的錯誤防禦，若在 LINE App 內載入或初始化失敗，會中斷流程並顯示紅叉錯誤畫面（包含詳細錯誤訊息），便於管理者除錯與使用者排查。案切換（即監聽的依賴項變更）時，第一時間清空該頁面所有與前一專案相關的 React 狀態（如客戶名單、問卷列表、表單輸入、可用標籤等），確保載入期間不會暫時呈現舊專案的資料，徹底防範跨專案的資料污染與顯示混淆。
- **Request 攔截器防衛機制**：在前端 Axios 攔截器中，強制唯有在 `config.headers['X-OA-ID']` 尚未被手動設定（如背景預載所有 OA 的 API 請求）時，才從當前網址路徑匹配注入 OA ID。這確保了背景非同步發起跨 OA 查詢時，Header 不會被當前網址強行覆蓋，徹底阻斷了快取資料串線與混淆的成因。

## 5. 基礎架構與連線穩定性
- **連線池管理 (Connection Pooling)**：
  - 後端集中由 `backend/db_utils.py` 管理資料庫連線，全面移除私有實作。
  - 強制使用 `try...finally` 模式確保執行後連線確實歸還，杜絕連線外洩 (Connection Leak)。
  - **因應 RDS 升級優化**：全面採用 `psycopg2.pool.ThreadedConnectionPool` 取代原有的自製簡易佇列。各租戶 (OA) 連線池上限提升為 10，以充分利用升級後的 120 條連線額度，並增強連線自動回收與併發處理能力。
  - **SQLAlchemy 連線池與例外判斷防禦 (2026-08-05 變更)**：針對 Heroku 頻繁切換頁面出現的 `QueuePool limit` 與 503 錯誤，於 `backend/app.py` 將 SQLAlchemy 引擎連線池調升為 `pool_size: 10` 與 `max_overflow: 10`，啟用 `pool_pre_ping: True` 防止無效死連線；修正全域 Exception Handler 改以 `isinstance(e, HTTPException)` 判斷放行，防範 SQLAlchemy 2.0 之 `TimeoutError` 誤被回傳導致 Flask 拋出 `TypeError` 爆發 503 錯誤；並於 `load_oa_context` 採用 `CachedOAConfig` 實作 60 秒輕量記憶體快取與全域 `g.current_oa_config` 綁定，徹底消除圖文選單 400 錯誤與開銷；重構 `GET /api/users` SQL 語法為 CTE 結構 (`WITH target_users`)，將 `LIMIT 200` 前置至用戶階段；並將前端 `App.jsx` 的預載機制收斂為僅預載當前選取之單一 OA，前端移除 `/customers` 預載且後端 `GET /api/customers` 加入預設 `LIMIT 200` 防禦，徹底消除多重併發引發 503 瓶頸。
- **動態環境解析**：透過 WebSocket 觸發時，會動態從 `OAConfig` 取得對應的機器人名稱與 Namespace，確保與本地及雲端引擎皆能順利溝通。
- **CDN 整合**：圖片上傳整合 GitHub API，並自動轉為 `jsDelivr` CDN 連結，以符合 LINE Bot API 對圖片 URL 的嚴格要求。

## 6. LIFF 問卷管理與防禦性更新機制
- **LIFF問卷防禦性編輯 (Defensive Survey Editing)**：
  - 為了解決編輯問卷時題目增刪改對歷史作答紀錄關聯的破壞性，系統實作了防禦性的 `PUT /api/liff-questionnaires/<survey_key>` API。
  - 對於前端提交具有 `id` 屬性的題目，系統會直接進行 `UPDATE` 以保留其在 `liff_questionnaire_questions` 資料表中的原生資料庫識別碼，保護歷史答案（Answers）的完整性。
  - 對於新增加的題目，系統進行 `INSERT`。
  - 對於從題目清單中移除的舊題目，則進行 `DELETE`。
- **Clipboard 複製防禦與 Fallback**：
  - 由於各瀏覽器及非安全環境（如非 HTTPS 網域）中對新版 `navigator.clipboard.writeText` 有嚴格的權限與焦點限制，前端 `copyText` 設計了 try-catch 架構與以 textarea 為主體的舊版 `document.execCommand('copy')` 雙層相容性機制，確保複製失敗時不影響建立流程的主狀態變更。
- **資料庫表格設計 (Survey Database Schema)**：
  LIFF 問卷模組採用多租戶結構（以 `app_id` 作為資料表字尾進行隔離），主要使用以下 5 個表格：
  1. `liff_questionnaires:{app_id}`：存放問卷主檔（包含 `survey_key`, `title`, `status`, `start_time`, `end_time`, `finish_message` 等，已廢除並移除無作用之 `liff_id` 欄位）。
  2. `liff_questionnaire_questions:{app_id}`：存放問卷的問題細節。
     - `options` (JSONB)：存放該題目單選/多選之所有可用選項。
     - `condition_detail` (TEXT)：限制詳情，依據 `condition_type` 紀錄特定的限制參數（例如字數限制的範圍 `"5,20"`）。
     - 其它欄位如：`content`、`answer_type`、`required`、`tags` 等。
  3. `liff_questionnaire_responses:{app_id}`：存放使用者的填寫紀錄主檔（記錄哪位 LINE 用戶 `line_user_id` 在何時 `submitted_at` 提交了哪份問卷，並包含 `display_name` 與 `picture_url`）。
  4. `liff_questionnaire_answers:{app_id}`：存放使用者的具體作答答案明細（每題的回答 `answer_value`，並與 questions 和 responses 關聯）。
  5. `Private_var:{app_id}`：用戶私有變數與標籤資料表。當使用者提交問卷且回答觸發標籤附加時，系統會在此表的 `tags` 欄位中合併寫入對應標籤，完成用戶畫像標籤化。
  6. `v_liff_questionnaire_results:{app_id}` (平面化 VIEW)：
     - 整合了 `responses`、`questionnaires`、`answers` 與 `questions` 四張表格。
     - 目的為讓開發者/管理員能在一張平面表中一目了然看見「哪位使用者、在什麼時間、填寫了哪一份問卷、回答了哪個問題、答案是什麼」，避免物理性合併表格導致一對多關係被破壞或難以做資料統計。
- **GitHub Pages 前端部署架構 (GitHub Pages Deployment)**：
  - 系統於 `liff-questionnaire/index.html` 提供了一套獨立運行的靜態填寫網頁。
  - 該網頁可直接部署於 GitHub Pages 上作為 LIFF App 的 Endpoint URL。
  - 網頁初始化時，會調用 LINE LIFF SDK 初始化並獲取用戶 profile 或模擬測試身分。
  - 解析網址 query string 中的 `surveyId` (問卷的 `survey_key`) 與 `oaId`。
  - 呼叫後端公開 API `GET /api/liff-questionnaires/public/<survey_key>?oaId=<oaId>` 取得問卷資訊。
  - 使用者填寫完畢並通過輸入驗證（如手機 09 開頭 10 碼、Email 格式等）後，呼叫 `POST /api/liff-questionnaires/public/<survey_key>/responses?oaId=<oaId>` 提交作答，並在成功後自動顯示 `finish_message` 並關閉 LIFF 視窗。


### Heroku Deployment Architecture
- 使用 Heroku Multi-Buildpack 進行部署 (Node.js + Python)。
- Node.js buildpack 透過根目錄的 `package.json` 的 `postinstall` 觸發前端編譯。
- Python buildpack 讀取根目錄 `requirements.txt` 並透過 `Procfile` 使用 `gunicorn` 啟動 Flask 伺服器。
- Flask 負責統一伺服前端打包完成的靜態檔案與處理 SPA 路由。

## 9. 前端 UI 渲染與樣式約定 (2026-06-02 新增)
- **排版行為一致性**: 對於長列表 (如自動旅程的專案與排程列表)，統一採用受限的最大高度 (max-height: calc(100vh - 280px)) 搭配局部垂直捲動 (overflow-y: auto)，以避免長列表導致外層頁面無限延伸，破壞側邊欄與整體版面的結構。
- **React 排序穩定性**: 在依賴頻繁輪詢更新狀態 (如訊息中心) 的列表元件中，若依賴時間 (timestamp) 等非唯一值作為排序依據，必須加入次要排序鍵 (例如 user_id) 作為 Tie-breaker，防止因預設不穩定排序造成的畫面隨機跳動現象。
- **外部資源整合顯示**: 系統應優先整合並顯示對用戶友善的外部資源名稱 (如透過 LINE API 取得之 displayName)，取代內部技術命名，提升可用性。

## GitHub Settings Refactor (2026-06-04)
1. **GitHub 圖片上傳 (upload.py)**: 改為全域依賴環境變數 (GITHUB_TOKEN, GITHUB_REPO, GITHUB_BRANCH, GITHUB_PATH)，移除前台的設定 UI (AdminPage.jsx)，統一全站的 GitHub 儲存庫設定。


## 網路聲量雷達 (SocialRadar) & AI 洞察助理 (AiInsight) (新增於最新更新)
- **前端實作**: 在 App.jsx 註冊了新的路由 /oa/:oaId/social-radar 與 /oa/:oaId/ai-insight，並對應到新增的 SocialRadar 與 AiInsight React 元件。
- **後端整合**: 兩者作為新的 Page 記錄新增於資料庫，且授權給現有的 OAConfig。目前為施工中佔位頁面。

- **圖文選單圖片載入狀態 (2026-07-02 新增)**: 於圖文選單圖片尚未載入完成時顯示載入動畫，優化 UX。

## 10. 對話問卷管理 (Dialog Questionnaire) 命名規範 (2026-07-21 新增)
- **資料庫識別區隔**: 在 `Q_bank` 的 `note` 欄位中，對話問卷的格式由原本的後綴 ` - 問卷管理` 修改為前綴 `問卷管理 - {自訂名稱}`，以便於在資料庫層級或是系統管理介面上，能夠統一前綴排序並與 `關鍵字回覆 - {自訂名稱}` 等其他系統模組的命名習慣對齊。

## 11. WebSocket Namespace 動態解析機制 (2026-07-28 新增)
- **權限設定連線隔離 (`app_name`)**：系統全面廢除舊有硬編碼 namespace (`/websoc`) 或過時之 `socket_name` 欄位，WebSocket 連線與事件觸發發送 (含 `send_socket_event` 與 `send_socket_events_batch`) 統一從權限設定 (`OAConfig.other_settings`) 優先解析 `app_name` 作為 Namespace (`/{app_name}`) 與訊息事件名稱 (`{app_name}_message`)，實現各機器人平台即時連線的嚴格隔離與動態綁定。
- **預設測試標籤注入 (`is_test`)**：發送所有 WebSocket 事件時，`socket_utils` 模組會自動檢查並為 Payload 字典注入 `"is_test": False` 預設屬性（除非呼叫端已明確指定），以利後端機器人引擎進行測試與正式連線之識別與區隔。

## 12. 加入好友設定 (Follow Rules) 模組架構 (2026-07-31 新增)
- **架構設計**：加入好友設定完全基於 `Q_bank:{app_name}` 資料表中 `type = 'Follow'` 的法則列進行管理，無需新增獨立資料表。
- **啟用狀態 (`content`)**：啟用時設為 `'*'`；停用時設為 `'OFF'`。
- **單一啟用檔護與提示**：同一時間只允許一個加入好友設定處於啟用狀態 (`content = '*'`)。若已有被啟用的加入好友訊息設定，當嘗試啟用其他設定時，前端與後端均會直接攔截並提示「已有被啟用的加入好友訊息設定，請先停用該設定後再嘗試啟用此設定。」，確保絕對不會非預期覆蓋。
- **固定語法注入 (`function`)**：所有透過該模組儲存之法則，其 `function` 欄位強制包含 `pri_set("name",sys.name(m)),pri_set("pic",sys.picture(m))`，以確保 LINE 用戶加入時自動保存姓名與頭貼 URL。後續 CRM 動作（標籤、圖文選單切換、自動旅程）則附加於該基本語法後。
- **`note` 欄位標記**：所有法則之 `note` 欄位強制包含 `加入好友訊息` 標記（如：`加入好友訊息 - 歡迎光臨`）。
- **無啟用法則時之預設機制 (Default Fallback)**：當檢測到資料庫中完全沒有啟用的 Follow 法則時，系統自動初始化一則預設加入好友法則，帶有預設歡迎訊息與條件式圖文選單切換語法 `[update(f"switch_rm|{x['ui_uuid']}") for x in getTable(...)[:1]]`（若無預設選單則完全不執行 update）。
- **欄位規格與歷程記錄**：所有 Follow 法則寫入 `Q_bank:{app_name}` 時，`state_out` 欄位固定設為 `'00000'`，`history` 欄位固定設為 `TRUE` (`True`)。

## 13. 群發數據統計與 CRM 後續轉換紀錄 (MVP v1.3) 架構 (2026-07-31 新增)
- **資料表設計**:
  - `broadcasts:<app_name>`: 擴充 `request_id`, `custom_aggregation_unit`, `sent_recipient_count` ($N$), `statistics_updated_at` 欄位。
  - `broadcast_recipients:<app_name>`: 紀錄群發發送時的受眾快照清單 (`broadcast_id`, `user_id`, `send_status`, `sent_at`)。
  - `broadcast_line_stats:<app_name>`: 儲存來自 LINE Official Insights API 抓取之 `delivered`, `unique_impression`, `unique_click`, `unique_media_played`, `unique_media_played_100_percent` 快照，採 15 分鐘 TTL 限流保護機制。
- **11 個 LINE 官方互動指標與 API 對應**:
  - `Request ID API` (`/v2/bot/insight/message/event?requestId=...`) 與 `Unit API` (`/v2/bot/insight/message/event/aggregation?customAggregationUnit=...`) 雙軌對應，處理 `overview.delivered` 呈現差異與母數標記。
- **6 個 CRM 後續關聯行為與 `ht_view` Live 查詢**:
  - 以受眾快照 (`broadcast_recipients`) 為基礎，直接針對 `ht_view:<app_id>` 資料庫視圖在指定時間區間 (`1d`, `3d`, `7d`, `30d`) 進行 live 查詢：
    - 新增任一標籤人數 (排除 `manual`, `unknown`) 與各標籤新增人數明細對應。
    - 加入任一旅程人數 (`status = 'success'`) 與各旅程加入人數明細對應。
    - 有後續行為人數 (標籤與旅程受眾之聯集去重 `COUNT(DISTINCT user_id)`) 與後續行為率 (`union_count / N`)。
- **前端介面 (`BroadcastStatsModal.jsx`)**:
  - 在群發卡片新增「成效」按鈕，展開彈窗儀表板呈現 17 項數據指標與時間區間切換控制。

## 14. 關鍵字排行統計與未命中訊息排行 (MVP v1.1) 架構 (2026-08-03 新增)
- **零 DB 變動與動態比對架構**:
  - 完全不更動 PostgreSQL 關聯結構與 DB 欄位，亦不改動 `Line-Bot-Main`。
  - 後端 `GET /api/statistics/keywords` API 即時對 `history:{app_id}` 的有效訊息與 `Q_bank:{app_id}` 啟用的關鍵字法則進行文字標準化比對。
- **文字標準化與無效訊息過濾**:
  - 標準化演算：英文轉小寫、全形/半形轉置、去頭尾與連續多餘空白。
  - 無效訊息過濾：自動排除純空白、標點符號、純 Emoji、純網址 URL、圖片/貼圖/影片及系統管理員 (`yzuadmin`, `system`) 訊息。
- **指標與雙排行統計**:
  - **整體指標**: 計算 `overall_match_rate` (整體關鍵字命中率 %)、`matched_total_count` (命中總次數)、`unmatched_total_count` (未命中總次數)。
  - **規則命中排行**: 統計每條 Q_bank 法則的 `hit_count` (命中次數)、`unique_users` (獨立人數) 與 `percentage` (命中占比 %)。自動清除 `|UPDATED:XXXX` 時間戳記與系統前綴/字尾。點擊規則名稱可導向 `/rule-designer` 法則編輯頁面。
  - **未命中訊息排行**: 整理未命中訊息之 `count` (出現次數) 與 `unique_users` (獨立使用者數)。點擊「建立規則」按鈕可帶入該未命中訊息文字跳轉至 `RuleDesigner` 並預填建立新規則。
- **前端整合 (`Statistics.jsx` & `RuleDesigner.jsx`)**:
  - `Statistics.jsx` 重構為頂部三大指標卡片 + 雙頁籤切換表格與全方位 CSV 匯出（單一檔案包含規則命中與未命中排行兩大區塊）。
  - `RuleDesigner.jsx` 支援讀取 URL 關鍵字參數，開啟時自動創建預填 draft rule。
## 15. 圖文選單套用來源解析與資料庫交易防禦機制 (2026-08-21 新增)
- **多來源探測與歸因架構 (`endpoints/richmenu.py`)**:
  - `GET /api/richmenu/<rich_menu_id>/apply-sources` 端點提供圖文選單套用來源透明化分析。
  - 深度解析自動旅程排程表 (`project_schedules`)、關鍵字規則表 (`Q_bank`)、問答庫表 (`QA_bank`) 與其他圖文選單 (`rich_menu_metadata`) 中指向目標選單 (`rich_menu_id` 或 `ui_uuid`) 的所有設定。
  - 同步結合用戶 `Private_var` 套用紀錄與 `history` 歷史互動歷程進行精準歸因比對。
- **資料表欄位精確對齊與防禦性查詢**:
  - 嚴格分離 `Q_bank`（具 `state_out` 欄位）與 `QA_bank`（無 `state_out` 欄位）的查詢結構，避免因無效欄位引發資料庫例外。
- **PostgreSQL 交易回滾保護 (Transaction Rollback Guard)**:
  - 在所有資料表探測與歷史檢索的 `try...except` 區塊中，一律加入 `if conn: conn.rollback()` 保護。
  - 防止單一查詢異常導致連線進入 `InFailedSqlTransaction` 交易中止狀態，確保後續來源分析與歸因比對流程 100% 穩定執行。

## 16. 關鍵字回覆來源歸因與 Private_var Metadata 注入機制 (2026-08-21 新增)
- **Message 事件來源 Metadata 注入 (`pri_set`) 與動態時間 (`sys.now`)**:
  - 當使用者於「關鍵字回覆 (`RuleDesigner.jsx`)」中設定附加動作（自動上標、加入自動旅程、連結圖文選單）時，系統會自動在 `Message` 類型規則的 `function` 欄位中注入寫入 `Private_var` 來源 metadata 的 `pri_set` 語法，並透過 Line-Bot-Main 內建的 `sys.now('%Y-%m-%d %H:%M:%S')` 於執行當下即時記錄精準觸發時間：
    - **自動上標 (Tags)**：針對每個標籤注入 `pri_set("tag_meta:<tag_name>", '{"source_type":"keyword","source_name":"<規則備註>","trigger_display":"觸發關鍵字: <關鍵字>","setting_url":"/ruledesigner","occurred_at":"' + sys.now('%Y-%m-%d %H:%M:%S') + '"}')`。
    - **連結圖文選單 (Rich Menu)**：注入 `pri_set("rich_menu_meta", '{"source_type":"keyword","source_name":"<規則備註>","trigger_display":"觸發關鍵字: <關鍵字>","setting_url":"/ruledesigner","occurred_at":"' + sys.now('%Y-%m-%d %H:%M:%S') + '"}')`。
    - **加入自動旅程 (Journey)**：注入 `pri_set("journey_meta:<project_id>", '{"source_type":"keyword","source_name":"<規則備註>","trigger_display":"觸發關鍵字: <關鍵字>","setting_url":"/ruledesigner","occurred_at":"' + sys.now('%Y-%m-%d %H:%M:%S') + '"}')`。
- **成對 Sensor 規則純淨動作隔離 (`strip_pri_set_meta`)**:
  - 後端 `rule_designer.py` 在 `create_rule` 與 `update_rule` 建立/更新成對的 `Sensor` 規則時，自動透過 `strip_pri_set_meta` 解析器過濾移除所有 `pri_set` 來源語法，保留乾淨的動作語法（如 `update(...)`），防止 Sensor 事件非預期覆蓋 Message 來源。
- **客戶中心 Tooltip 與歷史時間 Fallback**:
  - 當用戶命中關鍵字回覆並觸發動作後，客戶中心 (`CustomerCenter.jsx`) 與客戶詳情 API (`customers.py`) 讀取 `Private_var` 中的 `tag_meta:*`、`rich_menu_meta`、`journey_meta:*` 時，可直接解析顯示明確的關鍵字規則來源名稱、觸發關鍵字、精確發生時間與快速跳轉至 `/ruledesigner` 之設定連結。
  - 對於先前已觸發但未帶時間戳記之既有舊資料，後端 API 會自動 fallback 關聯該用戶在 `history` 互動歷程或最後互動時間作為 `occurred_at`，確保畫面上無「無紀錄」之缺漏。

## 17. 圖文選單權限切換雙向相容與防呆機制 (2026-08-21 新增)
- **多識別碼雙向比對 (`ui_uuid` 與 `rich_menu_id`)**:
  - 在 LINE Bot 工程用法則 `switch_rm|*` (Postback/Sensor) 中，全面升級為雙向智慧查詢：
    - 若傳入為 `richmenu-` 前綴之原生 LINE ID，優先透過 `rich_menu_id` 欄位查詢 metadata。
    - 若傳入為系統自訂 `ui_uuid`，則透過 `ui_uuid` 查詢，查無資料時自動 fallback 比對 `rich_menu_id`。
- **查詢防呆與零例外防護 (Zero IndexError Guard)**:
  - 將原本寫死之 `[0]` 下標索引用 Lambda 結構封裝：`(lambda res: ... if res else "")(...)`。
  - 當查無任何對應圖文選單記錄時，優雅返回空操作，徹底根除 `IndexError: list index out of range` 錯誤。
  - 安全解析標籤集合 `eval(pri('tag') or '[]')`，避免空值引發語法例外。

## 18. Flex 訊息按鈕 sys_bind 來源 Metadata 獨立欄位傳遞規範 (2026-08-21 升級)
- **`sys_bind` 獨立鍵名與單一 Metadata JSON (避免列表生成式 Local Scope 問題與長度超標)**:
  - 格式定義：`sys_bind|tags|journey|menu|val|tag_key|journey_key|menu_key|meta_json`
    - `c_cut(1)`: 標籤清單字串（如 `['標籤1']`）
    - `c_cut(2)`: 旅程 ID 字串（如 `6`）
    - `c_cut(3)`: 圖文選單 UUID（如 `mt16zcwfg2kbwbuj1dm`）
    - `c_cut(4)`: 顯示文字（如 `查看詳情`）
    - `c_cut(5)`: 標籤 Meta Key（如 `tag_meta:標籤1`，無標籤時為空字串）
    - `c_cut(6)`: 旅程 Meta Key（如 `journey_meta:6`，無旅程時為空字串）
    - `c_cut(7)`: 圖文選單 Meta Key（如 `rich_menu_meta`，無選單時為空字串）
    - `c_cut(8)`: 來源資訊 JSON（包含 `source_type`、`source_name`、`trigger_display`、`setting_url`）
- **Q_bank 標準單行寫入語法**:
  ```python
  pri_push('tag', eval(c_cut(1)), nd=True) if c_cut(1) else "",
  update(f"iup|{c_cut(2)}") if c_cut(2) else "",
  update(f"switch_rm|{c_cut(3)}") if c_cut(3) else "",
  update(c_cut(4)) if c_cut(4) else "",
  pri_set(c_cut(5), c_cut(8)) if c_cut(5) else "",
  pri_set(c_cut(6), c_cut(8)) if c_cut(6) else "",
### 4.7 來源透明化與智慧歸因系統升級 (2026-08-27)
- **自動旅程來源智慧歸因與去重 (backend/app.py & frontend/src/pages/Projects.jsx, FlexMessageEditor.jsx)**:
  - 徹底解決跨旅程 Flex 按鈕加入時來源分裂為「測試旅程」與「旅程訊息/flex訊息」兩行的問題。
  - 前端 `Projects.jsx` 在開啟 `ScheduleMessageEditorModal` 與 `FlexMessageEditor` 時完整傳遞 `project_name` 與 `step_id` 至 `sourceContext`。
  - 前端 `FlexMessageEditor.jsx` 在產生 `sys_bind` 與 `redirect` 之 Metadata 時，將完整來源上下文（旅程名稱、步驟編號）封裝進 `source_info` 物件。
  - 後端 `get_project_join_sources` 強化智慧比對邏輯：優先比對 `source_info` 與排程設定，若用戶端中繼資料為通用名稱（如「旅程訊息」），自動關聯至已掃描到的排程來源，杜絕重複未合併列產生。
  - 在存在具體配置來源時，自動清理計數為 0 的「人工操作」列。
- **圖文選單套用來源全庫主動掃描與歸因 (backend/endpoints/richmenu.py & frontend/src/pages/RichMenu.jsx)**:
  - 後端 `get_richmenu_apply_sources` 全面升級為全庫主動掃描架構：
    1. 關鍵字法則表 (`Q_bank`)：主動過濾系統工程法則 (`switch_rm|*` 等)，納入一般關鍵字規則與歡迎訊息 (`Follow`)。
    2. 自動旅程排程 (`project_schedules` + `QA_bank`)：深度解構 `QA|` 指標，完整掃描所有帶有此選單切換的步驟。
    3. 問答庫與群發 (`QA_bank`)：涵蓋群發訊息 (`bc_*`) 與問卷填寫後切換 (`form_*`)。
    4. 其他圖文選單 (`rich_menu_metadata`)：掃描所有設定了此選單按鈕切換的其他圖文選單。
    5. 全域預設選單 (`Global_var:default_rich_menu`)。
  - 即使尚無用戶套用，所有在資料庫中已配置的來源亦會完整列出於來源總覽中。
  - 前端 `RichMenu.jsx` 於請求 `/apply-sources` 時注入 `_bypassCache: true`，確保即時反映最新資料庫狀態，並完善支援所有來源標籤與跳轉設定。
- **群發廣播 ReferenceError 修復 (frontend/src/pages/Broadcast.jsx)**:
  - 修正建立群發訊息時開啟 Flex 訊息編輯器引用未定義變數 `selectedId` 導致之 `ReferenceError: selectedId is not defined` 錯誤，改為使用 `formData.id` 與 `formData.name`。

### 4.8 問卷填寫結束自動化動作升級 (2026-08-27)
- **問卷管理 (文字問卷) 完成後動作架構 (backend/endpoints/questionnaire.py & frontend/src/pages/Questionnaire.jsx)**:
  - 前端 `Questionnaire.jsx` 表單與編輯介面新增「問卷完成後動作」設定（完成後標籤 `finish_tags`、加入自動旅程 `finish_journey`、切換圖文選單 `finish_menu`）。
  - 後端 `questionnaire.py` 之 `build_questionnaire_direct` 於問卷結束規則（無 review 之最後一題答對規則，或有 review 之 `Q__99`「確認送出/1」規則）生成標準執行指令：
    - `update(f"set_tag|{formatted_tags}")`
    - `update(f"iup|{finish_journey}")`
    - `update(f"switch_rm|{finish_menu}")`
    - 自動寫入 `Private_var` 之 `tag_meta:<tag>`, `journey_meta:<journey>`, `rich_menu_meta`，並標準化記錄來源 `source_type: "form"`, `source_name: note`, `trigger_display: "問卷完成"`, `setting_url: "/questionnaire"`。
  - 後端 `get_questionnaire_detail` 端點實作反向解析，從完成規則中萃取完成後動作回傳給前端正確回填。
- **LIFF 問卷完成後動作架構 (backend/endpoints/liff_questionnaire.py & frontend/src/pages/LiffQuestionnaire.jsx)**:
  - 資料庫自動遷移：`liff_questionnaires:<app_id>` 表新增 `finish_tags` (JSONB), `finish_journey` (TEXT), `finish_menu` (TEXT) 欄位。
  - 前端 `LiffQuestionnaire.jsx` 新增完成後動作設定區塊與列表卡片狀態展示（完成標籤 Chip、旅程 Chip、選單 Chip）。
  - 作答提交端點 `public_submit_response` 全自動觸發：
    1. **標籤寫入**：合併完成標籤與各題標籤至 `Private_var`，並寫入 `tag_meta`（來源標記為 `LIFF問卷完成`）。
    2. **自動加入旅程**：直接呼叫 `batch_enroll_journey_users_internal` 將用戶加入旅程排程，並寫入 `journey_meta`。
    3. **切換圖文選單**：寫入 `rich_menu_meta` 並發送 WebSocket 事件 `switch_rm|{finish_menu}` 觸發 Bot 即時切換用戶選單。
    4. **官方帳號 Sensor 事件通知 (2026-10-02 新增，2026-10-06 擴充 survey_key)**：在資料庫事務 `conn.commit()` 提交後，自動組裝 `Liffquestionnaire|<survey_key>|<存在資料庫的id>|<答案1>|<答案2>|.....`（提取自 `survey["survey_key"]`、`response["id"]` 與依序作答內容，並自動將答案與 survey_key 中的 `|` 轉為 `/` 進行防呆），透過 `send_socket_event` 發送 `Sensor` 事件通知官方帳號伺服器。使 Line Bot 於 Q_bank（法則表）能依據特定問卷識別碼直觀進行條件匹配與客製化回覆分流。
- **來源透明化與主動探測升級 (backend/app.py & backend/endpoints/richmenu.py)**:
  - 自動旅程來源端點 `get_project_join_sources` 與圖文選單套用來源端點 `get_richmenu_apply_sources` 全面升級：
    - 主動探測文字問卷（`Q_bank` / `QA_bank`）中帶有旅程加入或選單切換的規則，歸類為 `form`（問卷管理）來源。
    - 主動掃描 `liff_questionnaires:<app_id>` 資料表，即使尚未有用戶填寫，也能在來源總覽完整列出設定了該旅程/該圖文選單的 LIFF 問卷名稱、觸發時機與跳轉按鈕。
### 4.9 對話問卷時區處理規範 (2026-09-02 新增)
- **台灣時區 (UTC+8) 強制綁定**：在 `backend/endpoints/questionnaire.py` 中，將前端傳入的無時區時間字串轉換為 Unix Timestamp (`sys.now()` 比對條件) 時，強制綁定台灣時區 `UTC+8` (`timezone(timedelta(hours=8))`)。避免因伺服器預設為 UTC 時區導致轉出的 Timestamp 延遲 8 小時（28,800 秒）。反向解析回前端時間選擇器時亦統一使用 `tz=TW_TZ`，確保起訖時間精確對齊台灣時間。

## 13. 關鍵字回覆圖文訊息 (Flex Message) 編輯與防禦機制 (2026-09-14 新增，Issue #38)
- **手動確認與防呆攔截模式 (Manual Confirmation Mode)**：
  - `FlexMessageEditor` 支援 `showFooter={true}` 與 `onConfirm` 回呼。在手動確認模式下，抑制背景自動儲存 (`auto-save`) 對父層狀態的覆蓋，防止未填寫完成的暫存資料污染父元件的 `msgRpyList`。
  - 彈窗底部固定提供「取消」與「完成並儲存」操作欄，並實作即時錯誤提示橫幅 (`validationError`)。
  - 點擊「完成並儲存」時強制執行 `validateCards()` 嚴格校驗：
    - 選項型模板：檢驗圖片網址、標題、說明文字不能為空白；按鈕名稱不可為空白；連結動作之網址不可為空白；傳送訊息動作之回傳文字不可為空白。
    - 圖片型模板：檢驗圖片網址不能為空白；圖片點擊動作若非無動作，其連結或回傳文字不可為空白。
    - 若有任何欄位未通過校驗，即時顯示警告訊息並阻擋關閉與儲存。
  - 點擊「取消」或彈窗右上角 `X` 關閉時，放棄未確認之修改並還原為開啟前的狀態，徹底杜絕半成品寫入。
- **訊息清單外層防呆 (Defense-in-Depth in Message Modal)**：
  - 在 `RuleDesigner.jsx` 的 `handleSaveMsgModal`（編輯回應訊息彈窗之確認並儲存）中，補齊對 `FlexSendMessage` 的資料結構遍歷檢查。若存在任何按鈕未設定名稱或回傳文字/網址為空，直接阻擋儲存並彈出 Toast 提示，防範舊資料或異常狀態繞過。
- **後端規則儲存防呆校驗 (`validate_rule`)**：
  - 在 `backend/endpoints/rule_designer.py` 的 `validate_rule` 函式中，深入解析 `msg_rpy` 陣列中所有 `FlexSendMessage` 的 bubble 與 carousel 內容，對圖片點擊動作 (`hero.action`) 與按鈕動作 (`footer.contents[].action`) 進行全面檢驗，嚴格禁止空的 `displayText`、`data` 或 `uri`，杜絕送出空訊息與 LINE 400 Bad Request 錯誤。




## 14. 系統全方位資安強化與正確性優化架構 (2026-09-17 新增)

### 14.1 全面端點身分鑑權與權限隔離 (Authentication & RBAC)
- **40 個未鑑權 API 端點全面防護**：
  - 涵蓋規則設計師 (`rule_designer.py`)、問卷管理 (`questionnaire.py`)、LIFF 後台問卷 (`liff_questionnaire.py`)、資料庫檢視器 (`db_viewer.py`)、統計分析與系統觸發核心 (`app.py`)。
  - 所有後台業務端點全面掛載 `@token_required` 裝飾器，非登入訪客強制阻擋 (HTTP 401 Unauthorized)。
  - 高機敏資料庫結構檢視 (`/api/db/tables`, `/api/db/data`) 與系統排程觸發器 (`/api/trigger`) 掛載 `@admin_required` 裝飾器，嚴禁一般使用者與未授權角色越權操作 (HTTP 403 Forbidden)。
  - 保留 LIFF 問卷前台公開作答路由 (`/public/liff-questionnaires/...`) 供 LINE App 終端用戶無縫填寫，兼顧前台高可用性與後台絕對安全。

### 14.2 跨租戶 (Cross-Tenant) 越權存取封堵
- **強制 HTTP 標頭 OA 存在性檢驗**：
  - 在 `backend/auth.py` 中，修復過往僅依賴 `g.current_oa_id` 檢查之漏洞。若惡意使用者於 HTTP 標頭傳入不存在或偽造之 `X-OA-ID`（例如 `999`），系統不再略過檢查，而是強制校驗當前操作者是否具備該 OA 之存取白名單或全域 Admin 權限，徹底杜絕多租戶越權與未授權租戶存取。

### 14.3 機敏除錯資訊與系統堆疊洩漏防護 (CWE-209 / OWASP A05)
- **除錯標頭清理**：
  - 於 `backend/app.py` 的 `add_debug_headers` 中，徹底移除帶有後端資料庫連線位址與連線字串特徵之 `X-Debug-DB` 標頭。
  - `X-Debug-OA-ID` 標頭僅在開發除錯模式 (`app.debug == True`) 下暴露，生產環境一律遮蔽。
- **全域未攔截例外遮蔽**：
  - 全域例外處理器 `handle_exception` 於非除錯環境下抑制詳細伺服器 Traceback 堆疊輸出，僅回傳安全且一致的 JSON 錯誤回應，防止攻擊者藉由畸形請求刺探後端檔案路徑、函式庫版本與內部變數。

### 14.4 PostgreSQL 陣列欄位 (Array Column) 動態型別相容性機制
- **資料庫欄位型別動態探測**：
  - 針對商案資料表（如 `Q_bank`）中 `content`、`state_in`、`check` 等可能定義為純文字或 PostgreSQL 陣列型別 (`_text` / `ARRAY`) 的歷史差異，於 `backend/endpoints/rule_designer.py` 中實作動態 schema 探測。
  - 系統自動比對 `information_schema.columns`，若目標欄位為 `ARRAY` 則自動將輸入字串或陣列包裝為 Python `list`，由 psycopg2 原生序列化為標準 SQL 陣列常數；若為純純量文字欄位則轉為字串，徹底排除 `malformed array literal` 造成的 SQL 500 錯誤。

### 14.5 前端健全性與使用者操作防呆 (Client-Side Robustness)
- **規則設計師未儲存防呆 (`beforeunload`)**：
  - 在 `frontend/src/pages/RuleDesigner.jsx` 注入 `window.onbeforeunload` 監聽。當使用者正在新增/編輯規則、開啟設定彈窗或處於未儲存狀態時，若使用者誤觸 F5、重新整理或關閉視窗，瀏覽器將跳出原生防呆確認提示，防止心血內容意外遺失。
- **全域網路異常與斷線監聽**：
  - 在 `frontend/src/api.js` 的 Axios Response 攔截器中，針對伺服器斷線、網路異常或 502/503 伺服器無回應派發 `network:error` 事件，使 UI 能即時顯示友善離線通知與重試按鈕，杜絕畫面無響應。

## 15. 資安 CIA 與 OWASP Top 10: 2025 全方位防護升級架構 (2026-09-21 新增)

### 15.1 資安 CIA 三要素落實
1. **機密性 (Confidentiality)**：
   - **高熵動態密鑰機制 (CSPRNG Key Generation)**：在 `backend/auth.py` 與 `backend/config.py` 中，消除靜態弱密鑰 `'dev_secret_key'`，若環境中缺少 `SECRET_KEY`，系統自動以 `secrets.token_urlsafe(32)` 生成具備 256-bit 熵值的動態運行密鑰，並輸出安全警示，徹底防禦離線偽造 JWT 權限提權 (OWASP A04:2025 Cryptographic Failures)。
   - **例外資訊脫敏 (Information Desensitization)**：在 JWT 鑑權失敗、檔案上傳異常與資料庫例外處，移除 `str(e)` 原始錯誤訊息輸出，全面改為統一標準安全提示，防止攻擊者藉由畸形請求獲取後端模組細節 (OWASP A10:2025)。
2. **完整性 (Integrity)**：
   - **開放重定向與 CRLF 注入防禦 (Open Redirect Defense)**：在 `backend/app.py` 的 `/api/redirect` 中，全面引入 `urllib.parse.urlsplit` 進行協定校驗。嚴格限制 scheme 必須為 `http` 或 `https`，禁止 `javascript:`, `data:` 等 XSS 偽協定；阻擋以 `//` 開頭的協議相對路徑；並對 URL 進行 `\r` 與 `\n` 換行符號檢驗，徹底根除 HTTP Response Splitting (CWE-113, OWASP A01:2025)。
   - **檔案上傳雙層防偽校驗 (Upload Integrity Guard)**：在 `backend/endpoints/upload.py` 中，引入 `werkzeug.utils.secure_filename` 消除路徑穿越 (`../`)；強制執行嚴格副檔名白名單 (`.png, .jpg, .jpeg, .gif, .webp`)；並在伺服器端讀取前導位元組進行 Magic Bytes 檢查 (PNG, JPEG, GIF, WEBP 特徵碼)，拒絕假借圖檔副檔名上傳的可執行檔或含 XSS 之 SVG/HTML 腳本 (OWASP A05:2025)。
3. **可用性 (Availability)**：
   - **廢止不安全測試登入端點**：將已廢棄且寫死固定帳密 `admin/admin` 的 `/api/login` 端點徹底停用並回傳 HTTP 410 Gone，杜絕身分驗證被暴力字典繞過 (OWASP A07:2025)。
   - **管理者權限鎖死防護 (Admin Lockout Prevention)**：在 `backend/endpoints/admin.py` 中，新增安全防呆規則：禁止管理者刪除當前自身登入之帳號；當系統僅剩最後一位管理者時，嚴格禁止刪除或降權，確保後台管理權限的連續可用性 (OWASP A06:2025)。
   - **全域 HTTP 安全標頭與 500 例外優雅降級**：於 Flask `after_request` 全域注入 `X-Content-Type-Options: nosniff`、`X-XSS-Protection: 1; mode=block`、`Referrer-Policy: strict-origin-when-cross-origin` 與 `X-Frame-Options: SAMEORIGIN`（LIFF 端點智能放行）；並掛載 `@app.errorhandler(500)` 全域捕獲非預期錯誤，避免 Uncaught Exceptions 暴露伺服器底層堆疊，維持服務可用性與穩健度 (OWASP A02:2025 / A10:2025)。

## 16. LIFF 問卷題型驗證與條件類型解耦防禦機制 (2026-10-06 新增)

### 16.1 後端驗證防禦與自由文字保護 (`backend/endpoints/liff_questionnaire.py`)
- **主從型別解耦**：在 `_validate_answer` 中，確立以 `answer_type`（題目型態）為主導之驗證體系。
- **純文字輸入防禦**：當題型為純文字 (`answer_type == 'text'`) 且非明確定義之字數限制 (`condition_type == '4'`) 時，系統自動忽略歷史殘留之 `condition_type`（如 2:數字, 3:單選選項, 5:手機, 6:Email, 7:日期），杜絕管理員在切換題型或複製題目時因殘留條件導致用戶輸入文字被誤判為格式錯誤。

### 16.2 後台題型切換自動正規化 (`frontend/src/pages/LiffQuestionnaire.jsx`)
- **狀態純淨化**：管理介面在提交問卷題目清單時，當題型為 `text` 且無自訂字數限制時，強制重置 `condition_type` 為 `'1'`（無限制），從前端來源根除殘留代碼存入資料庫之風險。

### 16.3 前端填寫端錯誤可視化與自動定位 (`liff_questionnaire/index.html`)
- **欄位級錯誤解析**：當問卷提交端點回傳 HTTP 400 且附帶 `fields` 錯誤明細時，前端解析題目 ID 並取得對應題號與標題，組裝為可讀性高的錯誤清單，同時在該題目卡片下方顯示紅色錯誤提示並平滑滾動至出錯位置，提升填寫者之除錯體驗。

## 17. LIFF 問卷支援換行文字與擴充時間題型架構 (2026-10-12 新增)

### 17.1 後端答案格式驗證與時間格式校驗 (`backend/endpoints/liff_questionnaire.py`)
- **擴充「時間」題型驗證**：新增 `answer_type == 'time'` 或 `condition_type == '8'` 之正規表達式驗證（`r"([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?"`），強制驗證填寫內容需符合 24 小時制 `HH:MM` 格式，與既有之「日期」題型（`YYYY-MM-DD`）共同構成時序欄位防護網。
- **純文字多行答案保護**：延續解耦架構，自由文字輸入（`answer_type == 'text'`）在包含換行符號（`\n`）時能無損存入資料庫明細表 `liff_questionnaire_answers`，CSV 匯出亦遵循 RFC 4180 標準以雙引號封裝多行資料。

### 17.2 後台問卷管理與作答呈現優化 (`frontend/src/pages/LiffQuestionnaire.jsx`)
- **答案類型擴充**：於 `answerTypes` 新增 `{ value: 'time', label: '時間' }` 選項，並在問卷題目設定儲存時將 `time` 自動映射為 `condition_type: '8'`。
- **作答明細多行排版優化**：於作答紀錄檢視對話框（Responses Dialog）之答案欄位加入 `whiteSpace: 'pre-wrap'` 與 `wordBreak: 'break-word'`，完整呈現填寫者於多行文字框中輸入的換行與段落結構。

### 17.3 獨立填寫端體驗升級 (`liff_questionnaire/index.html`)
- **文字題型多行化 (Textarea)**：將純文字題目渲染元素由單行 `<input type="text">` 升級為多行 `<textarea class="input-text" rows="3">`，搭配 `resize: vertical`，提供友善之長文填寫與換行體驗。
- **原生時間選擇器 (Time Input)**：新增時間題目分支渲染 `<input type="time" class="input-date input-time">`，在行動裝置上自動喚起原生輪播滾輪時間選擇器，並於前端表單提交時進行即時正則校驗。

## 18. 圖文選單多行文字與關鍵字回覆啟用狀態架構優化 (2026-10-12 新增)

### 18.1 圖文選單傳送文字動作多行文字體驗升級 (Issue #40)
- **多行編輯元件遷移 (`frontend/src/pages/RichMenu.jsx`)**：
  - 圖文選單「動作設定」中，當管理員選取「傳送文字」動作型態時，編輯元件由原本的單行 `<input type="text">` 改造為多行 `<textarea>` 元件。
  - 元件預設設定 `rows={4}`、最小高度 `minHeight: 80px`，並啟用垂直自訂縮放 (`resize: vertical`)，方便用戶檢視與編輯包含多段落、換行符號之文字指令或預設訊息。
  - 介面整合字數統計輔助標籤（顯示 `目前字數 / 300`），並於全域樣式庫 (`frontend/src/index.css`) 補強 `textarea:focus` 之黃金色高亮焦點外框 (`var(--primary-yellow)`)，維持全站一致性之深色模式極簡美學。

### 18.2 關鍵字回覆啟用/停用狀態條件式攔截架構 (Issue #39)
- **問題剖析與阻斷機制**：
  - 核心商案機器人 (`Line-Bot-Main/maingame.py`) 判斷規則命中時，先決條件包含：
    1. `check_state(m.state, rule['state_in'])`
    2. `check_content(m, rule['content'])`
    3. `check_check(m, rule['check'])`
  - 其中規則的 `history` 欄位僅作為回覆函式回傳值之一，用以指示是否寫入對話紀錄 (`return True, ..., rule['history']`)，並無阻斷比對之功能。原先 Superpages 簡易模式誤以 `rule.history` 作為啟用狀態開關，導致停用規則依然會被比對成功並觸發回覆。
  - 解決架構：透過 `check_check` 函式之運作機制（`return True if check_rule==[''] else all([main_eval(i,m) for i in check_rule])`），當 `rule['check']` 陣列包含字串 `'False'` 時，`main_eval('False', m)` 必然求值為布林值 `False`，使得 `check_check` 必定為 `False`，進而達成絕對不命中規則之目標。
- **前端狀態雙向聯動 (`frontend/src/pages/RuleDesigner.jsx`)**：
  - 定義 `isRuleEnabled(rule)`：規則需滿足 `rule.check` 不包含 `'False'` 且 `rule.history !== false` 方判定為啟用狀態。
  - 於卡片列表切換與編輯檢視中，點擊啟用狀態開關調用 `handleToggleRuleEnabled`：
    - 停用時：自動自 `rule.check` 追加 `'False'`，並同步設定 `rule.history = false`。
    - 啟用時：自動自 `rule.check` 剔除 `'False'`（若無其他條件則保留預設 `['']`），並同步設定 `rule.history = true`。
  - 於修改生效期間（日期/時間）或存檔時，自動維持並寫入對應之 `check` 與 `history` 屬性。
- **後端同步維護與歷史數據自動修復 (`backend/endpoints/rule_designer.py`)**：
  - 在 `create_rule` 與 `update_rule` 端點中，針對文字訊息規則 (`type == 'Message'`) 進行伺服器端雙重防護：當 `history is False` 時強制將 `'False'` 寫入 `check` 欄位；當 `history is True` 時安全剔除 `'False'`。同時自動將該條件同步至雙軌成對之 `Sensor` 規則。
  - 在 `list_rules` 載入 Q_bank 規則清單時，實作自癒檢測（Self-Healing）：自動識別歷史資料庫中 `history = FALSE` 但 `check` 未含 `'False'` 之舊有停用規則，即時更新資料庫之 `check` 欄位並自動觸發 WebSocket `trigger_sql_reload()`，徹底根除線上舊資料庫停用關鍵字依然回覆之異常。

### 18.3 關鍵字回覆陣列欄位 (check) 型別防禦與 LIFF 時間題型原生雙選單 UI 架構 (2026-10-12 新增)
- **關鍵字回覆陣列欄位型別防禦 (`backend/endpoints/rule_designer.py`)**：
  - **儲存失敗根因分析**：PostgreSQL 資料庫中 `check`、`content`、`state_in`、`msg_rpy`、`ans` 等欄位在 schema 中定義為陣列型別（`text[]` 或 `varchar[]`）。原先程式在探測 `information_schema.columns` 時僅核對 `data_type == 'ARRAY'`，當探測結果未完全覆蓋 `udt_name`（例如 `_text`）時，系統將陣列型別誤判為純量欄位，導致在執行解包時將 `['False']` 轉為純字串 `'False'`。在送交 psycopg2 執行 SQL `UPDATE` 時引發 PostgreSQL 拋出 `malformed array literal: "False"`（HTTP 500）。
  - **白名單與 UDT 型別雙重防護**：新增 `is_array_column(col_name, col_meta)` 判斷機制，強制將已知規則核心陣列欄位（`check`, `content`, `state_in`, `msg_rpy`, `ans`）與所有以底線開頭之 `udt_name`（如 `_text`, `_varchar`）判定為陣列欄位。在 `create_rule` 與 `update_rule` 中確保送入 SQL 佔位符 `%s` 的值 100% 為 Python `list`，徹底杜絕陣列型別破裂。
  - **關聯規則比對與模式參數傳遞修復**：修正成對之 `Sensor` 規則更新時的型態比對防呆，並在 `update_rule` 調用 `validate_rule_fields` 時正確傳入 `design_mode`。
- **關鍵字回覆前端錯誤回顯與狀態競態防禦 (`frontend/src/pages/RuleDesigner.jsx`)**：
  - 於 `handleSaveRow` 與 `handleToggleRuleEnabled` 引入 `overrideRule` 傳參機制，避免 React 閉包中的非同步 state 產生競爭問題。
  - 於錯誤攔截 (catch) 區塊完整解析並彈出 `err.response?.data?.error || err.message`，提供開發者與管理者透明之錯誤資訊。
- **LIFF 問卷時間題型原生雙選單 UI 架構 (`YZUIRL/liff_questionnaire/index.html`)**：
  - **免鍵盤原生雙選單**：為避免行動裝置或 LINE 內嵌瀏覽器彈出虛擬鍵盤干擾作答，將時間題型升級為小時 (00~23) 與分鐘 (00~59) 雙原生 `<select>` 下拉滾輪元件。點擊時自動在 iOS/Android 喚起原生滾動選擇器 (Wheel Picker)，徹底免除手動鍵盤輸入。
  - **即時回饋與快速填寫**：整合「⏱️ 填入現在時間」一鍵填入按鍵，並即時渲染時間標籤（如 `14:30`）。未完整選取時提示「請完整選取時間 (小時與分鐘)」，達到最高等級之行動端操作友善度與防呆性。

### 18.4 關鍵字回覆主鍵序列同步自癒架構與 LIFF 日期題型深色防溢出排版 (2026-10-12 新增)
- **關鍵字回覆主鍵序列自動同步與衝突自癒機制 (`backend/endpoints/rule_designer.py`)**：
  - **儲存失敗 (UniqueViolation) 根因分析**：在 PostgreSQL 中，若曾有操作（如匯入題庫、建立預設歡迎規則）手動指定 `id` 插入資料表，序列計數器（Sequence，如 `Q_bank:bot1_id_seq`）未隨之推進。當使用者於管理介面新增規則時，PostgreSQL 預設的 `nextval` 產生出已存在於表中的 `id`（例如 id=6），觸發 `duplicate key value violates unique constraint "Q_bank:bot1_pkey"` (Key id=6 already exists) 儲存失敗。
  - **三重序列探測與自癒校正 (`sync_table_sequence`)**：
    1. 透過 `pg_get_serial_sequence` 內省反射欄位序列；
    2. 若未取得，解析 `information_schema.columns` 中 `id` 欄位之 `column_default` 提取 `nextval('...')`；
    3. 若仍未取得，依循常用命名慣例（`"{table_name}_id_seq"`）動態校正。
    4. 執行 `SELECT setval(seq, max(max_id, 1), is_called)` 將序列安全推進至最新 `MAX(id)`。
  - **主動防禦與例外容錯重試**：在 `list_rules` 載入時背景靜默自癒；在 `create_rule` 執行前強制同步；若依然遭遇 UniqueViolation 例外，自動 rollback 並動態以 `forced_id = MAX(id) + 1` 強制指定 id 插入成功後再度二次同步序列，搭配 `create_follow_rule` 插入後即時校正，達成全鏈路零衝撞保障。
- **LIFF 問卷日期題型深色原生適配與 Flexbox 防溢出架構 (`YZUIRL/liff_questionnaire/index.html`)**：
  - **原生深色模式適配**：針對行動端瀏覽器（iOS Safari、Android Chrome、LINE WebView）原生 `<input type="date">` 常因未宣告深色主題而渲染出刺眼白色背景或按鈕之問題，引入 `color-scheme: dark;`、`-webkit-appearance: none;` 與圖示反轉濾鏡 (`filter: invert(1)`)，徹底根除白底問題。
  - **Flexbox 寬度收縮與防溢出重設**：在 `.question-card` 與外層容器加入 `min-width: 0; max-width: 100%; box-sizing: border-box; overflow: hidden;`，解決 Flexbox 子元素因 intrinsic minimum width 無法收縮導致衝出卡片邊界的經典排版溢出缺陷。
  - **快捷操作與動態預覽**：封裝 `.date-picker-wrapper`，提供「📅 填入今天日期」一鍵填寫按鍵與即時星期換算反饋標籤。

### 18.5 關鍵字回覆啟用狀態與 history 欄位徹底解耦架構 (2026-10-12 新增)
- **問題根因分析**：
  - 在先前針對 Issue #39 的實作中，曾誤將 `history = FALSE` 假設為規則已停用，並於 `list_rules` 載入時執行侵入性自癒掃描，將所有 `history == False` 規則的 `check` 欄位強行覆寫為 `['False']`。
  - 在 Line-Bot-Main 架構規範中，`history` (BOOL) 欄位純粹代表「是否將對話紀錄寫入對話歷史表記錄」，大量系統內建除錯與測試指令（如 `gid`, `gpush`, `timer`, `cache`, `iter`, `DB`, `getTable`, `delTable` 等）原生設計即為 `history = False`。
  - 導致管理者在後台（如 9014 bot1）操作或停用關鍵字時，掃描邏輯直接將題庫中既有的 33 筆 `history == False` 的舊指令全數誤標為停用 (`check = ['False']`)。
- **徹底解耦與非侵入式判定架構 (`backend/endpoints/rule_designer.py`, `frontend/src/pages/RuleDesigner.jsx`)**：
  - **後端侵入性邏輯全面剔除**：徹底移除 `list_rules` 中遍歷掃描並動態 `UPDATE` 資料表 `check` 欄位的危險程式碼，確保讀取 API 具備純讀取冪等性；移除 `create_rule` 與 `update_rule` 中依據 `history` 強制複寫 `check` 陣列的邏輯，後端對 `check` 與 `history` 保持各自獨立儲存。
  - **前端單一數據源判定**：重構前端 `RuleDesigner.jsx` 的 `isRuleEnabled(rule)` 函式，判定規則是否啟用純粹依據 `!checks.some(c => String(c).trim().toLowerCase() === 'false')`，完全不再核對 `rule.history !== false`。
  - **開關切換與儲存狀態隔離**：在 `handleToggleRuleEnabled` 與 `handleSaveRow` 中切換啟用/停用時，僅於 `check` 陣列中安全加入或移除 `'False'`，100% 保留規則原本的 `history` 欄位值，不再強行將 `history` 設定為 `true` 或 `false`。
- **線上受影響指令精準還原與快取重載**：
  - 針對多帳號商案（如 5014）資料庫 `"Q_bank:bot1"` 中被誤加上 `'False'` 的 33 筆指令，以標準題庫為基準精確剔除 `'False'`（包括精準還原 `id=2` 的 `['m.api_index<0']`、`id=42` 的 `["check_in('test_qa_01')"]`、`id=43` 的 `["check_in('NonExistTAG')==False"]` 等原生條件），並透過 WebSocket 發送 `SQL|True` 即時熱重載機器人記憶體。

### 18.6 GitHub 圖片上傳串流讀取修復與電腦版 LIFF 問卷環境攔截架構 (2026-10-12 新增)
- **GitHub 圖片上傳端點串流指針修復 (`backend/endpoints/upload.py`)**：
  - **問題根因排除**：修復在 `POST /api/upload/github` 上傳問卷底圖或圖文訊息時拋出 HTTP 400 錯誤之問題。原先程式碼在完成初步 Magic Bytes 檢驗 (`file.read()`) 後，於 `try` 區塊內部重複執行了第二次 `file_content = file.read()`，但因未重新 `file.seek(0)`，讀取指針已滯留於 EOF，使得第二次讀出的 `file_content` 變為空字節串 (`b''`)，觸發偽冒檔案型別防護 (`is_valid_image == False`) 而拋出 400 錯誤。
  - **單次讀取與資源重用**：移除 `try` 區塊內部重複的讀取與 Magic Bytes 判斷，直接沿用前端已通過檢驗之 `file_content` 進行 Base64 編碼，徹底根除上傳底圖失敗問題。
- **電腦版 LIFF 問卷環境主動攔截與提示架構 (`YZUIRL/liff_questionnaire/index.html`)**：
  - **桌面環境檢測**：封裝 `isDesktopBrowser()` 檢測函式，結合 `liff.isInClient()` 與 User-Agent 行動裝置特徵偵測，精準過濾桌面版環境（PC / Mac 瀏覽器，非手機 LINE App）。
  - **友善專屬攔截畫面**：當於桌面瀏覽器開啟問卷時，立即中斷非必要的 API 請求與 LIFF 網頁登入跳轉，渲染出沉浸式深色提示卡片，文案明確標註「**請使用LINE開啟此連結**」，並提供「📋 複製問卷連結」一鍵複製與 SweetAlert2 提示按鈕，大幅優化電腦版用戶體驗。









### 18.9 LIFF 問卷目標群組選單與完成結果群組推播架構 (2026-11-03 新增)
- **需求背景與 LINE LIFF SDK 規範限制**：
  - LINE 官方自 LIFF v2 起基於隱私考量，已從 `liff.getContext()` 回傳物件中移除 `groupId`、`roomId` 與 `utouId`。為達成「後台以群組名稱選取目標群組、LIFF 網址帶入 `groupId`、填畢後機器人將結果推播回該群組」之完整閉環，設計 URL Query 參數傳遞與 WebSocket `Sensor` 目標路由機制。
- **LINE 群組動態探索與名稱解析端點 (`GET /api/liff-questionnaires/line-groups`, `backend/endpoints/liff_questionnaire.py`)**：
  1. **候選群組探測与退群過濾**：自動掃描該官方帳號對應資料庫之 `"history:<app_id>"` 與 `"Private_var:<app_id>"`，提取所有 `C...` / `R...` 開頭（長度 33 字元）的群組 ID，並依據 `"history:<app_id>"` 中最新一筆 `Join`/`Leave` 事件動態排除最後狀態為 `Leave`（已退出）的群組。
  2. **LINE Group Summary API 即時名稱解析與快取**：結合 `OAConfig.other_settings` 中的 `line_token`，呼叫 LINE Messaging API `GET https://api.line.me/v2/bot/group/{groupId}/summary` 取得群組顯示名稱 (`groupName`) 與頭像 (`pictureUrl`)，並實作 5 分鐘記憶體快取 (`_line_group_summary_cache`)。若 API 回應 404（機器人已不在群組內）則自動剔除，確保前端下拉選單僅呈現有效群組名稱。
- **雙重群組選擇器與連結動態組裝 (`frontend/src/pages/LiffQuestionnaire.jsx`)**：
  1. **建立/編輯問卷預設綁定**：於左側「問卷完成後動作」區塊新增「推播目標群組 (選填)」下拉選單（顯示 `group_name`，值為 `group_id`），並將 `target_group_id` 持久化儲存於 `"liff_questionnaires:<app_id>"` 資料表。
  2. **問卷列表卡片即時切換**：於右側每張問卷卡片操作區旁提供「推播目標群組」下拉選單（預設代入該問卷綁定的 `target_group_id`，亦可隨時切換為其他群組或不指定群組）。
  3. **LIFF 連結注入 `groupId`**：`makeLiffUrl(survey)` 自動讀取當前選定的群組 ID 並寫入 URL Query 參數 `?groupId=C...`。
- **LIFF 填寫端與後端 Sensor 群組推播路由 (`YZUIRL/liff_questionnaire/index.html`, `backend/endpoints/liff_questionnaire.py`)**：
  - **填寫端參數透傳**：`liff_questionnaire/index.html` 自 `window.location.search` 與 `liff.state` 解析 `groupId`，於提交問卷時透過 `payload.group_id` 與 Query String 回傳至後端 `POST /api/liff-questionnaires/public/<survey_key>/responses`。
  - **個人歸因與群組推播分離**：
    - 完成後標籤 (`_merge_user_tags`)、自動旅程 (`finish_journey`) 與圖文選單切換 (`finish_menu`) 維持綁定填寫者個人 `identity["line_user_id"]` (`U...`)。
    - 發送 WebSocket `Sensor` 完成事件時，維持 `Liffquestionnaire|<survey_key>|<response_id>|<答案1>|<答案2>|...` 訊息格式不變，並將事件目標 `user` 指向 `target_group_id`（若未指定群組則回退為個人 `line_user_id`），使 `Line-Bot-Main` 在免修改核心程式碼的前提下，觸發 `Q_bank` 的 `Liffquestionnaire|*` 法則並直接將回應訊息推播至該 LINE 群組。


## [2026-11-03] 修復 Heroku 部署 SQLAlchemy 2.1 `ModuleNotFoundError: No module named 'psycopg'` 啟動崩潰

### 1. 問題根因
- `requirements.txt` 中 `Flask-SQLAlchemy==3.1.1` 未鎖定底層 `SQLAlchemy` 版本上限。當 Heroku 重新觸發建置時，自動安裝最新發佈的 `SQLAlchemy 2.1.x`（如 `2.1.6`）。
- `SQLAlchemy 2.1` 將 `postgresql://` 連線字串的預設 DBAPI 驅動由 `psycopg2` 改為 `psycopg`（Psycopg 3），導致啟動時執行 `import psycopg` 而拋出 `ModuleNotFoundError: No module named 'psycopg'`。

### 2. 雙重防護修正
- **明確指定 SQLAlchemy 驅動 (`backend/app.py`)**：將 `app.config['SQLALCHEMY_DATABASE_URI']` 的 `postgresql://` 前綴顯式轉換為 `postgresql+psycopg2://`，同時保留原 `DATABASE_URL` (`postgresql://`) 供原生 `psycopg2.connect` 使用。
- **版本鎖定 (`requirements.txt`, `backend/requirements.txt`)**：新增 `SQLAlchemy==2.0.36` 鎖定於 2.0 穩定分支，防止依賴自動跨版本升級造成行為變更。


## [2026-11-03] 改為統一動態群組參數 `&groupId=<%m.groupid%>` 並移除手動下拉選單

### 1. 架構簡化與跨群組通用連結設計
- **移除手動群組下拉選單 (`frontend/src/pages/LiffQuestionnaire.jsx`)**：
  - 移除左側表單與右側問卷卡片的「推播目標群組」下拉選單。
  - `makeLiffUrl(survey, includeDynamicGroup=true)` 於複製連結時統一在尾端附加原字面量 `&groupId=<%m.groupid%>`（不經過 URL 編碼，以確保 `Line-Bot-Main` 的 `re_function_new` 可直接識別 `<%...%>` 語法）。
- **跨場景自動適應 (`liff_questionnaire/index.html`, `backend/endpoints/liff_questionnaire.py`)**：
  - **在任一 LINE 群組由機器人發送**：`<%m.groupid%>` 自動替換為該群組 `C...` ID，填畢後觸發該群組的 `Liffquestionnaire|...` `Sensor` 事件並推播回該群組。
  - **在個人一對一對話由機器人發送**：`<%m.groupid%>` 替換為 `None`；前後端皆以正規表示式 `^[CR][0-9a-fA-F]{10,}$` 檢驗 `groupId`，非 `C`/`R` 開頭之合法群組 ID（如 `None` 或未替換的 `<%m.groupid%>`）一律自動視為空字串 `""`，將 `Sensor` 事件推播回填答者個人對話（`line_user_id`）。


## [2026-11-03] 精簡 LIFF 問卷管理頁面提示文字
- 移除 `frontend/src/pages/LiffQuestionnaire.jsx` 右側上方的 `Alert` 說明框，並將複製連結按鈕 Tooltip 還原為「複製 LIFF 連結」。


## [2026-11-03] 配合 LIFF 問卷 Minimal Clean Form UI 調整預設外圍主題底色
- 將 `frontend/src/pages/LiffQuestionnaire.jsx` 的預設 `themeColor` 由 `#FFD700` 調整為 `#F8FAFC`，配合新版白色極簡表單風格。

- 調整 `backend/endpoints/liff_questionnaire.py` (`public_submit_response`) 發送 WebSocket `Sensor` 事件之結構：維持 `"user": identity["line_user_id"]` 為填答者個人 LINE UID，並以獨立欄位 `"groupid": source_meta.get("group_id") or None` 傳遞來源群組 ID，確保 `Line-Bot-Main` 執行法則表時能正確以個人 `user_id` 讀取 `Private_var` (`pri(...)`) 與狀態機，同時將回覆與後續非同步 API 事件發送至目標群組。

- 擴充 LIFF 問卷答案類型 (`frontend/src/pages/LiffQuestionnaire.jsx`, `backend/endpoints/liff_questionnaire.py`)：將原本單一「文字」拆分為「文字 (`text`)」（單行不可換行）與「多行文字 (`textarea`)」（多行可換行），後端 `_validate_answer` 對 `text` 自動將換行字元正規化為空白，對 `textarea` 保留多行文字。


## [2026-11-12] 訊息中心群組與個人聊天室獨立管理架構 (Message Center Session Architecture)

### 1. 核心理念與 Session Key 聚合模型
商案歷史對話表 `history:{app_name}` 同時承載 1-on-1 個人私聊與群組多方對話。為避免對既有資料庫架構進行侵入性改動，系統在邏輯層將 Session Key 徹底解耦：
- **個人對話 (Personal Session)**：
  - **判定條件**：`group_id IS NULL` 且 `user_id NOT IN ('all', 'yzuadmin', 'system')` 且 `user_id NOT LIKE 'bc_%'`。
  - **Session Key**：`user_id`。
  - **屬性來源**：從 `Private_var:{app_id}` 關聯用戶 `name`、`pic`、`tag`、`unread_count`，依最後 Follow 事件判定 `is_following`。
- **群組對話 (Group Session)**：
  - **判定條件**：`group_id IS NOT NULL`。
  - **Session Key**：`group_id`。
  - **識別標記**：`is_group: true`。
  - **名稱與識別**：預設為 `'群組(' || RIGHT(group_id, 6) || ')'`，頭像設為群組識別圖示。
  - **退群狀態 (Leave Detection)**：查詢群組最新之 Join/Leave 事件，若最新事件為 Leave 則判定 `is_left: true`。

### 2. SQL CTE 查詢分流架構
在 `GET /api/users` API 中，利用 CTE（Common Table Expressions）進行條件分流，支援 `type=all|personal|group` 篩選：
```sql
WITH personal_cte AS (
    SELECT user_id, NULL::text as group_id, FALSE as is_group, MAX(timestamp) as last_time
    FROM "history:{app_id}"
    WHERE group_id IS NULL AND user_id NOT IN ('all', 'yzuadmin', 'system') AND user_id NOT LIKE 'bc_%'
    GROUP BY user_id
),
group_cte AS (
    SELECT group_id as user_id, group_id, TRUE as is_group, MAX(timestamp) as last_time
    FROM "history:{app_id}"
    WHERE group_id IS NOT NULL
    GROUP BY group_id
),
raw_sessions AS (
    -- 依據 type 參數執行 personal_cte、group_cte 或 UNION ALL 聯合查詢
)
```
在外層統一以 `last_time DESC NULLS LAST` 排序並限制前 200 筆，保障資料庫在海量歷史數據下的極致檢索效能。

### 3. 發話者資訊逐列樞紐架構 (LEFT JOIN LATERAL)
在 `GET /api/history/<group_id>` 群組歷史對話中，群組訊息包含多位成員的交互發言。為避免 N+1 查詢與傳統多表 JOIN 產生的笛卡兒積膨脹，採用 PostgreSQL 原生之 `LEFT JOIN LATERAL` 於單一 SQL 查詢中完成 EAV 模型屬性橫向樞紐化（Pivot）：
```sql
SELECT h.*,
       COALESCE(sender_info.sender_name, '') as sender_name,
       COALESCE(sender_info.sender_pic, '') as sender_pic
FROM "history:{app_id}" h
LEFT JOIN LATERAL (
    SELECT 
        MAX(CASE WHEN pv.name = 'name' THEN pv.value END) AS sender_name,
        MAX(CASE WHEN pv.name = 'pic'  THEN pv.value END) AS sender_pic
    FROM "Private_var:{app_id}" pv
    WHERE pv.user_id = h.user_id
) sender_info ON TRUE
WHERE h.group_id = %s
ORDER BY h.timestamp ASC;
```
此架構保證了每一次群組對話載入均具備 $O(1)$ 的查詢時間複雜度，並在前端對話氣泡上方即時呈現發話者的真實暱稱與頭像。

### 4. 前端標籤資料正規化與操作護欄架構 (2026-11-16)
- **標籤格式異構性與清洗機制 (`normalizeTagString`)**：
  - 後端 `Private_var` 的 `tag` 欄位以 Python 陣列字串（如 `['aaa']`、`['aaa', 'bbb']`）儲存，且多筆記錄由 PostgreSQL `string_agg` 以 `|` 串接。
  - 前端在 `fetchUsers` 接收資料時，先經由 `normalizeTagString` 進行階層式拆解：以 `|` 分割 ➔ 剝除首尾外層方括號 `[` 與 `]` ➔ 以逗號 `,` 拆解子元素 ➔ 剝除單引號 `'` 與雙引號 `"` ➔ 排除 `null`、`undefined`、`[]` 等雜質，保證進到記憶體狀態的永遠為乾淨的純文字陣列。
- **10 秒操作護欄比對對齊**：
  - 用戶在新增標籤時，記憶體護欄（`pendingTagAdditionsRef`）以純文字（如 `aaa`）為鍵。
  - 當伺服器回傳之標籤資料在第一時間完成正規化為純文字陣列（`tagParts`）後，`tagParts.includes(t)` 比對結果完全精準，消除了因鍵名格式脫節造成的重複追加（`['aaa']|aaa`）問題。

### 5. 標籤純文字傳輸與雙系統資料庫去重架構 (2026-11-16)
- **外部機器人純文字通訊協定對齊**：
  - 外部 Line Bot 服務對於 Socket 事件之 `set_tag|` 與 `del_tag|` 採純文字解析模式。若傳送陣列封裝字串（如 `set_tag|['aaa']`），外部機器人會將整個括號引號字串視為標籤本體存入資料庫。
  - 前端 `MessageCenter.jsx` 全面改為純文字指令發送：`set_tag|${tagName}` 與 `del_tag|${tagName}`。多標籤情境採用 `Promise.all` 逐筆發送純文字訊息，達成雙方協定百分之百對齊。
- **後端入庫元素級去殼與去重防禦機制**：
  - 後端 `/api/trigger` 在處理 `set_tag|` 時，除了支援純文字與舊格式解析，針對待新增的 `tag_list` 與從資料庫取出之既有標籤 `existing_tags`，一律執行元素級 `strip("[]'\" ")` 去殼清洗。
  - 此機制消除了 Python 字串比對時 `"['aaa']" != 'aaa'` 造成的 `dict.fromkeys` 去重失效問題，確保資料庫儲存的標籤列表永遠只有乾淨的純文字標籤（如 `['aaa', 'bbb']`），且能在用戶下一次新增標籤時自動淨化該用戶之歷史髒資料。



### 6. LIFF 問卷排程時間欄位校準機制與無縫更新架構 (2026-11-16)
- **原生時間選擇器 5 分鐘步進與 HTML5 相容規範**：
  - 前端採用 HTML5 標準的 `<input type="datetime-local" step="300">` 封裝於 MUI `TextField`。
  - 設定 `step: 300`（300 秒 = 5 分鐘）使 WebKit / Blink 等標準瀏覽器原生 Picker 在展開分針或分鐘下拉選單時，嚴格以 5 分鐘為間距刻度呈現（`00, 05, 10, 15, ..., 55`），減少管理員微調誤觸率。
- **雙端四捨五入正規化 (Normalization) 與跨日時鐘邊界容錯**：
  - **前端護欄 (`roundToNearest5Minutes`)**：針對手動鍵入（鍵盤繞過 Picker）情境，於 `onBlur` 失焦時利用時間戳記四捨五入至最近的 5 分鐘倍數（例如 `14:12` ➔ `14:10`，`14:13` ➔ `14:15`，`23:58` ➔ 隔日 `00:00`），並在既有問卷載入時預先校正，防止歷史非 5 倍數時間造成瀏覽器原生 `stepMismatch` 阻擋表單提交。
  - **後端防禦 (`_align_to_5_minutes`)**：在 `backend/endpoints/liff_questionnaire.py` 的 `_parse_time` 解析層加入時間對齊運算，確保任何由 API 寫入之開始與結束時間秒數與微秒必為 00，分鐘必為 5 之倍數。
- **時序邏輯檢核與無縫熱更新 (Zero-Downtime Hot-Reload)**：
  - 前後端均設有時序檢驗（`end_time > start_time`），避免設定邏輯矛盾。
  - 問卷填答 API 維持無狀態設計（Stateless），排程判定採用標準 PostgreSQL `TIMESTAMP` 比較（`start_time <= now_tw <= end_time`），發布熱更新過程完全不中斷既有問卷填答之用戶。


---
## [2026-11-16] 已發佈圖文選單無縫熱更新架構（先建後刪＋非同步用戶遷移＋尺寸防呆）

### 1. 核心設計理念與架構解耦
針對 LINE Messaging API 之圖文選單（Rich Menu）不可變（Immutable）限制，實作「網頁端直接編輯已發佈選單，底層自動執行 Blue-Green 先建後刪＋無縫轉移綁定」之熱更新機制。
- **內部識別碼解耦 (`ui_uuid`)**：前端互切選單全面採用 `switch_rm|<ui_uuid>`，外部法則、Flex 按鈕與自動旅程皆依據 `ui_uuid` 關聯。編輯已上架選單時**保留原 `rich_menu_metadata` 之主鍵 `id` 與 `ui_uuid`，僅替換底層 `rich_menu_id`**，使所有外部綁定 100% 自動無縫生效，免除重設規則的困擾。

### 2. 後端規格與非同步遷移機制 (`backend/endpoints/richmenu.py`)
- **複製/繼承舊選單底圖端點 (`POST /<newRichMenuId>/copy-image/<oldRichMenuId>`)**：
  - 優先自全域快取 `_IMAGE_CACHE` 讀取，若快取未命中則向 LINE Data API (`GET /{oldRichMenuId}/content`) 下載舊二進位底圖並上傳至新選單。
  - **選單尺寸變更防呆**：比對新舊選單 `size.width` 與 `size.height`，若偵測到尺寸改變且未提供新圖片，直接拒絕沿用舊圖並回傳 `400 Bad Request` (`size_mismatch`)，防止觸發 LINE API 圖片與選單尺寸不合之錯誤。
- **中繼資料替換與非同步用戶遷移 (`save_rich_menu_metadata` & `async_migrate_rich_menu_users`)**：
  - 移除已上架選單的草稿唯讀鎖定，僅阻擋將已生效選單退回草稿。
  - 當偵測到 `old_rich_menu_id` 替換為 `new_rich_menu_id` 時，更新中繼資料後立即向前端回傳成功，避免連線逾時。
  - 全數個人綁定用戶轉移一律改由後端背景執行緒 (`Background Thread`) 異步執行：
    1. 自 `Private_var` 撈取所有 `name='rich_menu' AND value=old_rich_menu_id` 之用戶，每 500 人一批呼叫 LINE `bulk/link` 改綁至 `new_rich_menu_id`。
    2. 同步更新 `Private_var` 中的 `rich_menu` 與 `rich_menu_meta`。
    3. 同步更新 `OAConfig.other_settings['rich_menu_mappings']`（相容舊版標籤設定）。
    4. 若該選單為標籤限定 (`status == 'restricted'`)，背景觸發 `bulk_check_and_update_rich_menu` 重新對齊最新標籤用戶。
    5. 檢查 LINE Alias 清單，將指向舊 ID 之 Alias 更新改綁至新選單 ID。
    6. **保留安全緩衝時間 (Safe Buffer Interval，3秒)** 確保伺服器處理完畢後，安全呼叫 LINE API 刪除 `old_rich_menu_id`（絕不調用 `check_and_clear_dependencies`，確保法則綁定完好）。
    7. 清除舊底圖記憶體快取。

### 3. 前端交互與防呆優化 (`frontend/src/pages/RichMenu.jsx`)
- **開放已發佈選單編輯入口**：列表卡片統一為「<Edit2 /> 編輯」按鈕，`handleEditMenu` 解除 `viewOnly` 唯讀鎖定；針對 LINE API 原生載入之選單自動還原 `switch_rm|` 為 `richmenuswitch` 動作並派發持久 `ui_uuid`。
- **尺寸變更前端強制校驗**：若管理員修改選單版型尺寸（如由全版改半版），強制要求重新上傳底圖，阻止沿用舊圖。
- **沿用舊圖發佈**：管理員未重新上傳底圖時，自動呼叫後端 `copy-image` 端點完成繼承。
- **介面狀態與離開防呆**：
  - 編輯已發佈選單時標題明確提示「編輯已發佈選單」，隱藏儲存草稿按鈕，主按鈕顯示「更新並發佈至 LINE」。
  - 關閉或返回列表時新增二次確認防呆彈窗，避免使用者誤觸導致編輯內容遺失。


---
## [2026-11-17] 5014 資料庫商案標準 Schema 補齊與多租戶表格對齊架構

### 1. 商案租戶標準規格 (Standard Tenant Schema Specification)
Superpages 針對每個官方帳號（Official Account / Bot App）定義了標準的 23 張核心業務表格與視圖：
- **規則與訊息模組**：`AD_bank:{app}`, `Global_var:{app}`, `Private_var:{app}`, `QA_bank:{app}`, `Q_bank:{app}`, `history:{app}`, `ht_view:{app}`
- **自動旅程模組**：`projects:{app}`, `project_schedules:{app}`, `user_project_status:{app}`, `cron_table:{app}`
- **圖文選單模組**：`rich_menu_metadata:{app}`
- **問卷管理模組**：`liff_questionnaires:{app}`, `liff_questionnaire_questions:{app}`, `liff_questionnaire_answers:{app}`, `liff_questionnaire_responses:{app}`, `v_liff_questionnaire_results:{app}`, `question_table:{app}`, `questionnaire_meta:{app}`, `questionnaire_groups:{app}`
- **群發廣播模組**：`broadcasts:{app}`, `broadcast_recipients:{app}`, `broadcast_line_stats:{app}`

### 2. 補齊歷程與版本對齊
- **缺失表格補全**：目標資料庫 `140.138.176.197:5432/5014` 原先缺少 `broadcast_line_stats:bot2` 與 `broadcast_recipients:bot2`，已透過原子性 Migration 腳本補齊，表格數提升至 47 張（`bot1` 23 張 + `bot2` 23 張 + `System_var` 1 張）。
- **新版欄位擴充對齊**：
  - `broadcasts:bot2` 同步加入 `sent_recipient_count` (int), `statistics_updated_at` (timestamp), `locked_recipients` (jsonb), `request_id` (varchar), `custom_aggregation_unit` (varchar), `audience_mode` (varchar)。
  - `liff_questionnaires:bot2` 同步加入 `finish_tags` (jsonb), `finish_journey` (text), `finish_menu` (text), `target_group_id` (text)。
  - `rich_menu_metadata:bot1` 與 `bot2` 同步加入 `group_id` (varchar), `ui_uuid` (varchar)。
- **安全保障機制**：DDL 執行一律採用 `IF NOT EXISTS`，不複製亦不覆蓋任何既有資料，抽檢驗證確認原有 22 萬筆 history 及各用戶 Private_var 狀態完全未受影響。

---
## [2026-11-17] 訊息中心群組聊天室完整群組/成員真實資訊與快取優先架構

### 1. 雙層快取與快取優先讀取設計 (Cache-First Read Pattern)
- **零阻塞檢索架構**：
  - `GET /api/users` 負責側邊欄個人與群組對話清單的檢索。為避免外部 LINE API 造成請求延遲或連線池枯竭，該端點嚴禁進行任何同步的外部 HTTP 請求。
  - 在 SQL 投影中採用 `COALESCE(NULLIF((SELECT value FROM "Private_var:{app_id}" WHERE user_id = u.group_id AND name = 'name' LIMIT 1), ''), '群組(' || RIGHT(u.group_id, 6) || ')')` 與頭像 `pic` 的 `COALESCE` 運算，確保已獲取的群組資料優先顯示，未獲取前秒級 fallback 至預設標識，保障列表查詢具備恆定之高效能。

### 2. LINE Group Summary 異步獲取與持久化架構
- **非同步熱更新機制**：
  - 封裝 `sync_group_summary_info(app_id, group_id, force=False)`，僅針對 `C` 開頭之有效群組呼叫 LINE Messaging API `GET /v2/bot/group/{groupId}/summary`。
  - 當用戶點擊群組對話載入歷史紀錄 (`GET /api/history/<group_id>`) 時，若檢測到該群組在 DB 尚未建立完整名稱，透過守護執行緒 (`threading.Thread(daemon=True)`) 在背景異步觸發 Summary 抓取。
  - 資料回傳後立即持久化寫入 `"Private_var:{app_id}"` 的 `name` 與 `pic`，日後所有列表檢索與 Header 渲染皆能直接命中快取。
- **退群 404 防呆與狀態保留**：
  - 若官方帳號已被踢出群組或已退群，LINE API 將回傳 HTTP 404。後端妥善攔截該狀態並記錄日誌，嚴格禁止覆蓋或清空 DB 內現存之歷史快取值。

### 3. 未加好友群組成員專用 Profile 取得架構
- **專用群組成員端點整合**：
  - 針對未加官方帳號為好友的群組發言成員，一般 Profile API (`/v2/bot/profile/{userId}`) 會回傳 404。
  - 後端 `refresh_customer_profile` 擴充支援 `group_id` 參數。當處於群組情境時，改用群組成員專屬端點 `GET /v2/bot/group/{groupId}/member/{userId}` 取得真實名稱與頭貼。
  - 成員資料寫入 `Private_var` 後，歷史對話已具備的 `LEFT JOIN LATERAL` 樞紐查詢（$O(1)$ 複雜度）將自動在氣泡上方呈現成員真實名稱與頭像。

### 4. 前端防破圖與智能分流元件架構 (`<UserAvatar>`)
- **無縫 Fallback 與自動修復機制**：
  - 擴充 `<UserAvatar>` 支援 `isGroup` 與 `groupId` 屬性。
  - 群組模式（`isGroup: true`）：預設採用黃色底與外框的經典 `<Users>` 圖示，若有自訂圖片則呈現完整大頭貼。當頭貼載入失敗時，觸發 `onError` 自動向 `/customers/group/<group_id>/refresh-summary` 請求最新快取。
  - 群組成員模式（`groupId: string`）：當成員頭貼載入失敗時，`onError` 自動帶入 `group_id` 向 `/customers/<user_id>/refresh-profile?group_id=<group_id>` 請求成員端點修復，達成自我修復（Self-Healing）之穩健體驗。

### 5. 背景執行緒租戶隔離與前端快取狀態機補強 (2026-11-24)
- **背景任務跨租戶連線安全模型**：
  - 凡由 Flask Request Handler 派發至 `threading.Thread` 之背景任務，必須於主執行緒預先擷取 `g.current_db_url` 與 `line_token` 並透過參數顯式傳遞；`db_utils.get_db_connection()` 內部存取 `g` 全面加上 `has_app_context()` 保護，確保無 App Context 時絕不拋出 `RuntimeError` 或誤連預設主庫。
  - `GET /api/users` 列表回傳前僅收集名稱仍為預設 `群組(...)` 且未退群的 `C` 開頭群組，由單一背景執行緒循序呼叫 `sync_missing_groups_batch()`（單次最多 10 個群組，搭配 `(app_id, group_id)` 300 秒記憶體冷卻 TTL），兼顧即時補齊與 LINE API Rate Limit 防護；查無 `pic` 時 SQL 統一回傳 `''` 交由前端 `<UserAvatar>` 呈現黃色群組佔位圖。
- **前端圖片快取競態防護 (`UserAvatar.jsx`)**：
  - 透過比對 `picUrl !== imgSrc` 避免重複重置 `status`，並以 `imgRef.current.complete && imgRef.current.naturalWidth > 0` 主動辨識瀏覽器記憶體快取已載入完成之圖片，確保頁籤切換重掛載時頭貼零閃爍、不消失。


---
## [2026-11-24] 綜合數據關鍵字排行跳轉與規則設計器參數帶入競態修復

### 1. 多機器人路由對齊 (`frontend/src/pages/Statistics.jsx`)
- 綜合數據頁面中「未命中訊息排行」的「建立規則」按鈕與「規則命中排行」的規則名稱連結，統一修正為符合多租戶前端路由規格之 `/oa/${oaId}/ruledesigner`（未命中建立規則附加 `?keyword=${encodeURIComponent(item.unmatched_message)}`），確保 React Router 正確匹配且 Axios 攔截器能從網址自動擷取 `X-OA-ID`。

### 2. 非同步載入後注入草稿機制 (`frontend/src/pages/RuleDesigner.jsx`)
- 採用 `useSearchParams` 結合 `pendingKeywordRef` 暫存外部帶入的 `keyword` 參數，將草稿規則建立時機移至 `fetchRules()` 完成取得既有規則列表 (`loadedDrafts`) 之後，以 `[newRule, ...loadedDrafts]` 一次性合併並展開 `selectedRuleIndex = 0`，徹底消除掛載同步寫入被非同步 API 回傳覆寫的競態條件。
- 注入完成後透過 `setSearchParams({}, { replace: true })` 清除 URL 查詢參數並歸零 `pendingKeywordRef`，防止儲存後觸發重載或按 F5 重整時重複建立草稿；同步移除自動填入 `searchTerm` 的副作用，確保返回列表時呈現完整規則清單。


---
## [2026-11-24] 綜合數據關鍵字排行分頁筆數調整

- **前端分頁顯示密度優化 (`frontend/src/pages/Statistics.jsx`)**：
  - 將關鍵字統計與排行共用之分頁常數 `ITEMS_PER_PAGE` 由 `20` 調整為 `8`，規則命中排行與未命中訊息排行統一改為每頁呈現 8 筆（超過 8 筆時右上角自動顯示分頁切換器）；後端回傳上限與 CSV 全量報表匯出行為皆維持原規格不變。


---
## [2026-11-30] 訊息中心群組重複聊天室修復、發送端 `groupid` 防呆與 `Join` 系統提示架構

### 1. 問題根因與雙軌歸戶查詢架構 (`backend/app.py`)
- **問題根因**：當管理員自訊息中心對 LINE 群組（`C`／`R` 開頭）發送訊息時，若事件未帶入 `groupid`，寫入 `"history:{app_id}"` 之紀錄會成為 `user_id = 'C...'` 且 `group_id IS NULL`。原 `GET /api/users` 的 `personal_cte` 僅以 `group_id IS NULL` 判斷個人聊天室，導致同一群組被拆分為「個人」與「群組」兩筆重複項目；且 `GET /api/history/<user_id>` 群組查詢僅比對 `h.group_id = %s`，使該類訊息無法顯示於右側群組對話框。
- **個人／群組分類與歷史相容歸戶 (`GET /api/users`)**：
  - `personal_cte` 新增 `AND user_id LIKE 'U%%'` 條件，與 `group_id IS NULL` 共同嚴格限定個人私聊僅包含 LINE 個人用戶，徹底排除 `C`/`R` 開頭群組 ID。
  - `group_cte` 改以 `COALESCE(group_id, user_id)` 聚合 `group_id IS NOT NULL OR (group_id IS NULL AND (user_id LIKE 'C%%' OR user_id LIKE 'R%%'))`；外層 `last_message`、`last_message_category` 與 `recent_messages` 子查詢同步改為 `(group_id = u.group_id OR (group_id IS NULL AND user_id = u.group_id))`，確保既有 `group_id IS NULL` 的群組發送紀錄無須資料遷移即可正確歸戶與排序。
- **群組歷史訊息相容查詢 (`GET /api/history/<user_id>`)**：
  - `is_group` 判定擴充涵蓋 `str(user_id).startswith(('C', 'R'))`。
  - 群組歷史查詢之 `after`、`before+limit`、`limit` 與全量 4 個分支統一改為 `WHERE (h.group_id = %s OR (h.group_id IS NULL AND h.user_id = %s))`，完整還原並呈現後台對群組發送之歷史訊息。

### 2. 前後端雙層 `groupid` 防呆與 `Join` 友善系統提示 (`backend/app.py`, `frontend/src/pages/MessageCenter.jsx`)
- **發送端雙層防呆**：
  - 前端 `sendMessage()` 偵測目標為群組（`currentUserInfo?.is_group` 或 `selectedUser` 為 `C`/`R` 開頭）時，於 `/api/trigger` payload 主動補齊 `groupid: selectedUser`。
  - 後端 `POST /api/trigger` 在呼叫 `send_socket_event(data)` 前檢驗 `target_id` 若為 `C`/`R` 開頭且未帶 `groupid`，自動補上 `data['groupid'] = target_id`，向下相容舊版前端。
- **`Join` 事件系統提示呈現**：
  - 前端 `MessageCenter.jsx` 將 `category === 'join'`（原顯示為 `none`）於對話區改渲染為置中系統提示膠囊「機器人已加入群組」（含時間戳記且不渲染發話成員頭像），並於側邊欄預覽 `formatSidebarMessage` 與對話搜尋 `getSearchableText` 同步轉換為「機器人已加入群組」；列表卡片 `key` 調整為 `${u.is_group ? 'g' : 'p'}-${u.user_id}` 強化防禦。



---
## [2026-11-30] 群發數據統計彈窗新增 LINE 官方 API 數據規範提示說明

- **前端提示區塊結構與規範揭露 (`frontend/src/components/BroadcastStatsModal.jsx`)**：
  - 針對串接 LINE Messaging API 官方端點 `Get user interaction statistics`（`/v2/bot/insight/message/event`）與 `Get statistics per unit`（`/v2/bot/insight/message/event/aggregation`）之限制，於「LINE 官方互動指標」提示區明確標示「非即時統計（1~2 小時，最長 24 小時）」、「20 人互動門檻限制」與「14 天更新視窗（逾 14 天維持最後一次抓取之歷史紀錄）」，降低受眾不足 20 人或發送逾 14 天時的使用者困惑。
  - 外層容器改以 MUI `<Box>`（`<div>`）封裝標題與 `<ul>/<li>` 條列項目，避免 `<span>` 內嵌區塊元素之 DOM 巢狀警告；後端 `/broadcast/<id>/stats` API 與資料庫快取邏輯均維持不變。


## [2026-12-01] LIFF 問卷日期與時間題型作答區間限制架構
- **零 Schema 變更之資料結構複用 (`backend/endpoints/liff_questionnaire.py`)**：
  - 直接複用既有 `liff_questionnaire_questions:{app_id}.condition_detail` (TEXT) 欄位儲存區間設定 JSON：`{"enabled": true, "min": "YYYY-MM-DD"|"HH:MM", "max": "YYYY-MM-DD"|"HH:MM"}`；未啟用或舊問卷維持空字串 `""`，達成 100% 向下相容與零資料庫遷移成本。
- **後端雙重驗證與正規化 (`backend/endpoints/liff_questionnaire.py`)**：
  - 新增 `_time_to_minutes()`、`_parse_range_config()` 與 `_validate_and_normalize_question_range()` 輔助函式。
  - 於 `create_survey` 與 `update_survey` 寫入前驗證所有 `date`/`time` 題型之區間規則（啟用時起迄皆必填、日期需為合法日曆日期、時間不支援跨日且須滿足 `結束 >= 開始`），不合法時回傳 HTTP 400。
  - 於 `_validate_answer()` 補齊日期合法性與 `[min, max]` 區間驗證，防止答題端繞過前端或舊版行動 WebView 限制失效。
- **後台問卷設計介面 (`frontend/src/pages/LiffQuestionnaire.jsx`)**：
  - 於每題「答案類型 + 必填」下方與「答此題後加入標籤」上方，針對 `date` 與 `time` 題型條件渲染區間限制設定區塊（含啟用 `Switch` 與開始/結束輸入欄位）。
  - 時間區間輸入套用 `step: 300` 與失焦自動對齊 5 分鐘刻度（`roundTimeToNearest5Minutes`，上限 `23:55`），確保與 LIFF 前台 5 分鐘刻度選單完全一致。
  - 實作切換 `answer_type` 自動重置區間狀態、`handleStartEdit()` 解析還原與 `handleSubmit()` 前端防呆驗證。



---
## [2026-12-08] 群發排程對象計算方式（`audience_mode`）步驟 3 流程對齊與前後端資料流修補

- **前端建立精靈流程對齊 (`frontend/src/pages/Broadcast.jsx`)**：
  - 解決新建群發時「步驟 1 設定受眾」與「步驟 3 選擇排程發送」之時序矛盾：將「排程群發對象計算方式（`recalculate` 送出時重新計算／`lock` 鎖定目前名單）」從步驟 1 移至步驟 3 的「排程發送」設定區內，於選擇排程發送且受眾為標籤（`tag`）或客戶群（`group`）時即時顯示並可切換，並於同頁「廣播摘要確認」同步呈現受眾類型與對象計算方式。
  - 於新建、草稿編輯與唯讀檢視載入路徑統一初始化與還原 `audience_mode`（缺省預設 `'recalculate'`）。
- **後端 API 讀寫缺口補齊 (`backend/endpoints/broadcast.py`)**：
  - `GET /broadcast/` 回傳項目補齊 `audience_mode` 欄位（針對舊資料 `NULL` 自動 fallback 為 `'recalculate'`）。
  - `PUT /broadcast/<id>` 補齊 `audience_mode` 之 `UPDATE` 持久化，並於 `POST` / `PUT` 端點強制實施 `('recalculate', 'lock')` 白名單驗證；既有 `broadcasts:<app_name>` 資料表結構與 `POST /broadcast/<id>/execute` 排程執行邏輯完全向下相容且無需資料庫遷移。



---
## [2026-12-08] 前端跨模組客戶群清單（`GET /customers/groups`）解析對齊修復

- **回應結構對齊與防禦性相容 (`frontend/src/pages/Broadcast.jsx`, `frontend/src/pages/Projects.jsx`, `frontend/src/pages/RichMenu.jsx`)**：
  - 後端 `GET /api/customers/groups`（`backend/endpoints/customers.py`）契約為直接回傳頂層 JSON 陣列 `[{ group_name, member_count, description }, ...]`（供 `CustomerCenter.jsx` 直接消費）。
  - 將群發訊息、自動旅程與圖文選單三處原誤取 `.groups` 屬性（導致陣列讀取 `undefined` 而回退為空陣列 `[]`）之解析邏輯，統一改為 `Array.isArray(res.data) ? res.data : (res.data?.groups || [])`，在不更動後端與資料庫的前提下徹底消除三模組客戶群下拉選單空白問題。


---
## [2026-12-08] 訊息中心群組 `Leave` 事件系統提示優化 (`frontend/src/pages/MessageCenter.jsx`)
- **系統事件統一呈現**：比照既有 `Join` 事件規格，將群組退群事件（`category` 不分大小寫比對為 `leave`，資料庫 `content = 'none'`）於前端訊息中心統一轉換為「機器人已退出群組」：
  - **聊天室訊息區**：將原本的 `isJoinEvent` 擴充為 `systemEventLabel`，使 `join` 與 `leave` 共用置中系統提示膠囊（含時間戳記與 `highlightText` 搜尋高亮），不再渲染左側成員頭像氣泡或原始 `none` 文字。
  - **左側聊天室列表預覽**：`formatSidebarMessage` 新增 `category === 'leave'` 回傳 `'機器人已退出群組'`。
  - **對話內容搜尋**：`getSearchableText` 新增 `lowerCat === 'leave'` 回傳 `'機器人已退出群組'`，支援搜尋命中與跳轉定位。
- **無後端與資料庫異動**：後端 `GET /api/users`、`GET /api/history/<user_id>` 與 `is_left` 退群攔截機制皆已原生回傳並支援 `Leave` 事件，本次屬純前端零停機靜態更新。



---
## [2026-12-10] 群發任務狀態 (`status`) 與發送模式 (`send_type`) 解耦及錯誤提示強化

- **後端狀態與發送模式解耦 (`backend/endpoints/broadcast.py`)**：
  - `POST /broadcast/` 移除原本「只要 `send_type == 'scheduled'` 即強制設為 `status = 'scheduled'`」的耦合邏輯，改為依白名單 `('draft', 'scheduled', 'sending')` 尊重請求之 `status`：草稿（`draft`）可同時保存 `send_type = 'scheduled'` 與選填的 `scheduled_at` 而不進入排程或鎖定；僅非草稿之排程請求強制要求提供合法 `scheduled_at`。
  - `PUT /broadcast/<id>` 支援於切換回 `send_type == 'immediate'` 或顯式傳入空字串／`None` 時同步將資料庫 `scheduled_at` 清為 `NULL`，避免舊預約時間殘留，並針對非法日期格式統一回傳 HTTP 400 JSON。
- **前端具體錯誤原因透傳 (`frontend/src/pages/Broadcast.jsx`)**：
  - `saveDraft()` 與 `finishBroadcast()` 錯誤處理改為優先讀取 `err.response?.data?.error || err.response?.data?.message || err.message`，並針對 `Network Error` 提供明確繁體中文提示，確保後端驗證與異常原因能準確呈現於 Toast 通知。



---
## [2026-12-10] 群發數據統計提示文案精簡與檢視模式標籤唯讀防護補齊

- **統計彈窗提示精簡 (`frontend/src/components/BroadcastStatsModal.jsx`)**：
  - 將「20 人互動門檻限制」與「14 天更新視窗」兩項條列文案去技術化與精簡，降低一般使用者閱讀負擔。
- **群發檢視模式 `<TagInput>` 唯讀鎖定 (`frontend/src/pages/Broadcast.jsx`)**：
  - 善用共用元件 `TagInput.jsx` 原生內建之 `disabled` 機制，於群發步驟 1 補傳 `disabled={(formData.status === 'sent' || formData.status === 'scheduled')}`，在不改動共用元件及其他 8 個模組的前提下，完整鎖定檢視模式之標籤移除與編輯操作。



---
## [2026-12-14] 前端路由別名相容重導與自動旅程 `projectId` 初始化保留架構

- **純前端路由相容層 (`frontend/src/App.jsx`)**：
  - 針對後端與歷史 `Private_var:{app_id}` 來源紀錄（`tag_meta:*`、`journey_meta:*`、`rich_menu_meta`）所寫入之複數路徑 `/liff-questionnaires` 與路徑參數格式 `/projects/:projectId`，在保留原有單數與查詢參數標準路由的前提下，於 `<Routes>` 新增受 `ProtectedRoute` 包覆之別名重導路由：
    - `/oa/:oaId/liff-questionnaires` → `LiffQuestionnaireRedirect`（`replace` 導向 `/oa/:oaId/liff-questionnaire`，保留 `location.search`）。
    - `/oa/:oaId/projects/:projectId` → `ProjectDetailRedirect`（`replace` 導向 `/oa/:oaId/projects?projectId=:projectId`，透過 `URLSearchParams` 合併其餘查詢參數）。
  - 達成零後端異動、零資料庫遷移即可同時相容歷史紀錄與所有跨模組（客戶中心、自動旅程來源分析、圖文選單來源分析）之「前往設定」跳轉，且瀏覽器「上一頁」不會陷入重導迴圈。
- **自動旅程頁跨頁參數防覆寫 (`frontend/src/pages/Projects.jsx`)**：
  - 於 `useEffect(..., [location.pathname])` 初始化重置流程中改先讀取 `new URLSearchParams(location.search).get('projectId')`，若有值則保留該 `projectId` 而不重置為 `''`，消除與上方 `useEffect(..., [location.search])` 於初次掛載時的覆寫競態，確保跳轉後正確載入目標旅程排程。



---
## [2026-12-14] 客戶中心標籤純文字 Socket 協定對齊與讀寫端去殼清洗架構

- **批次標籤 Socket 協定與交易時序對齊 (`backend/endpoints/customers.py`)**：
  - 延續 2026-11-16 訊息中心「外部 LINE Bot 純文字 `set_tag|`／`del_tag|` 協定」架構，將 `add_tag_batch()` 與 `batch_operations()`（`add_tags`）原發送 `set_tag|{str(tag_names)}` 的實作改為展開對每個 `(uid, t)` 逐筆發送純文字 `set_tag|{t}`，並由 `send_socket_events_batch()` 於單一連線批次送出，兼顧批次效能與協定一致。
  - 同步修正 `batch_operations()`（`remove_tags`）原僅通知 `del_tag|{tag_names[0]}` 的缺口，改為逐標籤發送 `del_tag|{t}`。
  - `add_tag_batch()`、`delete_tag()` 與 `batch_operations()` 之背景執行緒（Socket 通知與 Rich Menu 更新）全面改為於 `conn.commit()` 提交成功後再啟動，消除資料庫交易未提交前與外部機器人並發寫入 `Private_var:{app_id}` 的覆寫競態。
- **統一標籤去殼解析與前端送出清洗 (`backend/endpoints/customers.py`, `frontend/src/pages/CustomerCenter.jsx`)**：
  - 於 `customers.py` 新增 `_clean_tag_name()` 與 `_parse_clean_tags()`，支援解析並剝除標準清單與單／多標籤雙重包裹字串（如 `["['正宇']"]`、`["['A', 'B']"]`），套用於全數客戶中心標籤讀寫端點（`get_customers`、`get_tags`、`get_customer_details`、`add_tag_batch`、`delete_tag`、`batch_operations`），同時保護圖文選單、關鍵字規則與加入好友設定共用之 `GET /api/customers/tags` 清單。
  - 前端 `CustomerCenter.jsx` 的 `handleAddTagToGroup()` 與 `handleSidebarAddTag()` 在送出前統一執行 `trim` 與空值過濾。



---
## [2026-12-14] 客戶中心側邊欄標籤資訊圖示、刪除同步與批量選單狀態隔離優化 (`frontend/src/pages/CustomerCenter.jsx`)

- **右側欄標籤統一渲染管線**：
  - 收斂右側個人詳情欄的標籤呈現為單一 `displayTags` 管線（`sidebarDetails.tags` → `selectedCustomerForSidebar.tag_objects` → `selectedCustomerForSidebar.tag`），消除備援分支缺少 `<Tooltip>` 與 `<Info>` 來源圖示的落差，並於切換不同 `user_id` 時重置 `sidebarDetails` 避免前一位客戶資料短暫殘留。
- **手動刪標籤全鏈路本地狀態同步與競態防護**：
  - 維持 `POST /api/trigger`（`del_tag|<tagName>`）刪除介面不變，於 `handleSidebarDeleteTag()` 同步過濾 `customers`、`selectedCustomerForSidebar`（兩者皆同時更新 `tag` 與列表優先消費的 `tag_objects`）與 `sidebarDetails.tags`。
  - 詳情查詢 `useEffect` 依賴收斂為 `activeSidebarUserId = selectedCustomerForSidebar?.user_id`，杜絕本地更新標籤或基本欄位時重複觸發 `GET /customers/<user_id>/details` 與非同步 Socket 刪除產生覆寫競態。
- **上下批量操作下拉選單狀態隔離**：
  - 以三態具名欄位 `openBatchMenu`（`null | 'top' | 'bottom'`）取代原本共用的布林值 `batchMenuDropdownOpen`，確保客群檢視上方橫幅與下方懸浮操作列之「更多批量操作」各自獨立開合、互斥不重疊。
