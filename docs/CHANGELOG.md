# CHANGELOG

## [2026-12-14] - 修正客戶中心側邊欄標籤資訊圖示缺失、刪標籤目錄未同步與批量操作選單連動展開
### Fixed (修復)
- **補齊客戶個人詳情欄標籤資訊 `(i)` 圖示 (`frontend/src/pages/CustomerCenter.jsx`)**：
  - 統一右側欄標籤資料來源 `displayTags`（優先讀取 `sidebarDetails.tags`，備援依序沿用 `selectedCustomerForSidebar.tag_objects` 與 `tag`），並以同一套模板統一渲染 `<Tooltip><Info /></Tooltip>` 與 `<X>` 刪除鈕，確保載入期間或備援分支亦完整顯示來源資訊圖示。
  - 切換不同客戶時同步重置 `sidebarDetails`，避免短暫殘留上一位客戶的標籤。
- **修正手動刪除標籤後左側目錄未同步更新 (`frontend/src/pages/CustomerCenter.jsx`)**：
  - 維持既有 `POST /api/trigger`（`del_tag|<tagName>`）呼叫，於 `handleSidebarDeleteTag` 改採平行狀態更新，同步過濾 `customers`（含 `tag` 與 `tag_objects`）、`selectedCustomerForSidebar`（含 `tag` 與 `tag_objects`）與 `sidebarDetails.tags`，使左側客戶列表即時移除已刪標籤。
  - 將側邊欄詳情載入 `useEffect` 依賴由整個物件改為 `selectedCustomerForSidebar?.user_id`，防止刪除標籤更新本地物件後立刻重拉 `/details` 造成非同步覆寫競態。
- **拆分上下「更多批量操作」下拉選單為獨立狀態 (`frontend/src/pages/CustomerCenter.jsx`)**：
  - 將原本共用的布林 state `batchMenuDropdownOpen` 改為具名位置狀態 `openBatchMenu`（`null | 'top' | 'bottom'`），使客群檢視頂部橫幅與底部懸浮列之「更多批量操作」各自獨立展開、互不連動，並於選擇操作、切換頁籤、返回或取消選取時自動收合。

## [2026-12-14] - 修正客戶中心新增標籤資料庫雙重括號與顯示格式錯誤（對齊外部機器人純文字協定）
### Fixed (修復)
- **對齊客戶中心 `set_tag|`／`del_tag|` 純文字 Socket 協定與提交時序 (`backend/endpoints/customers.py`)**：
  - 比照訊息中心 2026-11-16 標籤修復規格，移除 `add_tag_batch` 與 `batch_operations`（`add_tags`）中將 `tag_names` 轉為 Python list 字串（`set_tag|['正宇']`）的發送邏輯，改為對每位目標用戶與每個標籤逐筆發送純文字事件 `set_tag|{t}`，杜絕外部 LINE Bot 將外層括號引號視為標籤本體並覆寫為 `["['正宇']"]` 的問題。
  - 同步修補 `batch_operations`（`remove_tags`）原先僅發送 `del_tag|{tag_names[0]}` 的遺漏，改為逐標籤發送 `del_tag|{t}`。
  - 將 `add_tag_batch`、`delete_tag` 與 `batch_operations` 之背景執行緒（`notify_socket`、`update_menus`）統一移至 `conn.commit()` 之後啟動，消除交易未提交之讀寫覆寫競態。
- **補齊讀寫端標籤去殼清洗防禦 (`backend/endpoints/customers.py`, `frontend/src/pages/CustomerCenter.jsx`)**：
  - 新增共用輔助函式 `_clean_tag_name()` 與 `_parse_clean_tags()`（支援拆解單／多標籤雙重包裹字串與去重），套用於 `get_customers`、`get_tags`、`get_customer_details`、`add_tag_batch`、`delete_tag` 與 `batch_operations`，確保入庫格式恒為標準 `['正宇']`、畫面與跨模組下拉選單皆顯示乾淨純文字 `正宇`，且能正確對應 `tag_meta:{t}` 來源資訊。
  - 前端 `CustomerCenter.jsx` 於 `handleAddTagToGroup` 與 `handleSidebarAddTag` 送出前補齊字串 `trim` 與空值過濾。

## [2026-12-14] - 修正客戶中心自動旅程「前往設定」路由空白問題（新增前端別名重導與旅程參數保留）
### Fixed (修復)
- **新增 LIFF 問卷複數路徑與自動旅程子路徑前端相容重導 (`frontend/src/App.jsx`)**：
  - 新增 `LiffQuestionnaireRedirect`（`/oa/:oaId/liff-questionnaires` → `/oa/:oaId/liff-questionnaire`）與 `ProjectDetailRedirect`（`/oa/:oaId/projects/:projectId` → `/oa/:oaId/projects?projectId=:projectId`）兩條受 `ProtectedRoute` 保護之 `replace` 重導路由，並完整保留原有查詢參數。
  - 在不更動後端與資料庫歷史紀錄的前提下，同步修復客戶中心（標籤／自動旅程／圖文選單）、自動旅程加入來源分析與圖文選單套用來源分析點擊「前往設定」時因路徑格式不一致導致之空白頁問題。
- **修正跨頁帶入 `?projectId=` 初次載入遭清空 (`frontend/src/pages/Projects.jsx`)**：
  - 調整 `location.pathname` 監聽器初始化邏輯：若 `location.search` 已帶有 `projectId` 查詢參數則予以保留（否則維持清空為 `''`），避免覆蓋剛剛解析之目標旅程 ID，確保從 `/projects/:projectId` 或 `?projectId=` 跳轉進入時能正確開啟對應旅程排程。

## [2026-12-10] - 精簡群發數據統計提示文案與補齊檢視模式標籤唯讀保護
### Fixed & Improved (修復與優化)
- **精簡群發數據統計彈窗提示文案 (`frontend/src/components/BroadcastStatsModal.jsx`)**：
  - 將「LINE 官方互動指標」提示區之「20 人互動門檻限制」與「14 天更新視窗」改為對使用者更直覺簡潔的說明文字（標題與「非即時統計」維持不變）。
- **補齊檢視模式標籤受眾唯讀保護 (`frontend/src/pages/Broadcast.jsx`)**：
  - 於步驟 1 之 `<TagInput>` 補傳 `disabled={(formData.status === 'sent' || formData.status === 'scheduled')}`，使檢視已發送／已排程廣播內容時自動隱藏標籤移除鈕（`×`）並鎖定輸入，防止使用者誤以為可刪除標籤，同時不影響新建與草稿編輯模式。

## [2026-12-10] - 修正新建排程群發儲存草稿誤標為已排程、編輯草稿清除預約時間與錯誤提示強化
### Fixed & Improved (修復與優化)
- **解耦群發任務 `status` 與 `send_type` (`backend/endpoints/broadcast.py`)**：
  - `POST /broadcast/` 改為尊重請求傳入之 `status`（白名單限 `draft` / `scheduled` / `sending`），新建排程任務點擊儲存草稿時維持 `status = 'draft'` 且允許 `scheduled_at` 選填（有填寫則正常解析保存），不再強行覆寫為 `scheduled` 導致假排程鎖死。
  - 僅於非草稿之排程請求（`status != 'draft'` 且 `send_type == 'scheduled'`）強制檢核 `scheduled_at` 必填。
- **補齊編輯草稿清除 `scheduled_at` 與格式防呆 (`backend/endpoints/broadcast.py`)**：
  - `PUT /broadcast/<id>` 當切回 `send_type == 'immediate'` 或顯式傳入空值清空 `scheduled_at` 時同步設為 `None`，避免殘留舊預約時間；同步加入狀態白名單與日期格式錯誤（HTTP 400）防護。
- **強化前端儲存／操作失敗原因提示 (`frontend/src/pages/Broadcast.jsx`)**：
  - `saveDraft()` 與 `finishBroadcast()` 統一優先萃取後端回傳之 `err.response?.data?.error`／`message` 及網路錯誤說明，明確告知使用者失敗原因，不再僅顯示通用 `err.message`。

## [2026-12-08] - 訊息中心群組 Leave 事件系統提示優化
### Improved (優化)
- **群組 `Leave` 事件友善呈現 (`frontend/src/pages/MessageCenter.jsx`)**：
  - 比照 `Join` 事件規格，將 `category === 'leave'`（原顯示為 `none`）於聊天室訊息區改以 `systemEventLabel` 渲染為置中系統提示膠囊「機器人已退出群組」（含時間戳記與搜尋高亮，不誤顯示成員頭像）。
  - 側邊欄最新訊息預覽（`formatSidebarMessage`）與對話內容搜尋（`getSearchableText`）同步將 `leave` 轉換為「機器人已退出群組」，不再出現原始 `none` 文字。

## [2026-12-08] - 修正群發訊息、自動旅程與圖文選單無法顯示客戶群下拉清單問題
### Fixed (修復)
- **同步修正三處前端 `GET /customers/groups` 回應格式解析 (`frontend/src/pages/Broadcast.jsx`, `frontend/src/pages/Projects.jsx`, `frontend/src/pages/RichMenu.jsx`)**：
  - 後端 `GET /api/customers/groups` 原生回傳頂層 JSON 陣列（`[{ group_name, member_count, description }, ...]`），上述三個頁面原誤以 `res.data.groups || []` 解析導致恆為空陣列、下拉選單無任何客戶群選項。
  - 統一改為防禦性相容寫法 `Array.isArray(data) ? data : (data?.groups || [])`，同步修復群發訊息「客戶群受眾」、自動旅程「選擇目標客戶群」與圖文選單「指定客戶群」三處清單顯示，並維持後端 API 契約不變以確保客戶中心不受影響。

## [2026-12-08] - 修正群發排程對象計算方式設定步驟與後端 `audience_mode` 缺口
### Fixed & Improved (修復與優化)
- **移轉「排程群發對象計算方式」至步驟 3 確認發送 (`frontend/src/pages/Broadcast.jsx`)**：
  - 移除步驟 1（設定受眾）中原先綁定 `send_type === 'scheduled'` 導致建立時隱藏、檢視時才鎖定出現的舊區塊，改移至步驟 3（確認發送）的「排程發送」設定區內（於選擇「排程發送」且受眾為「標籤受眾」或「客戶群受眾」時顯示）。
  - 於初始表單、`handleCreateNew`、`handleEdit` 與 `handlePreviewSent` 顯式初始化與還原 `audience_mode`（預設 `'recalculate'`）。
  - 補齊步驟 3「廣播摘要確認」的 `group` 客戶群受眾顯示與「對象計算方式」摘要項目，並為唯讀檢視模式之預約時間輸入框補上 `disabled` 保護。
- **補齊後端 `audience_mode` 讀寫與驗證 (`backend/endpoints/broadcast.py`)**：
  - `GET /broadcast/` 列表回應補上 `'audience_mode': b.get('audience_mode') or 'recalculate'`，解決檢視與草稿編輯無法還原「鎖定目前名單」的問題。
  - `PUT /broadcast/<id>` 更新草稿／任務 SQL 補齊 `audience_mode=%s` 欄位寫入，並於 `POST /broadcast/` 與 `PUT /broadcast/<id>` 加入 `'recalculate'` / `'lock'` 白名單防護。

## [2026-12-07] - 修正圖文選單首次發佈確認彈窗過時文案
### Fixed (修復)
- **更新首次發佈確認文案 (`frontend/src/pages/RichMenu.jsx`)**：
  - 配合系統已支援已發佈圖文選單無縫熱更新編輯功能，將 `handleOpenPublishModal` 中首次發佈的確認提示由 `確定要發佈至 LINE 嗎？發佈後內容將鎖定無法再次編輯。` 修正為 `確認要發布至 LINE 嗎？`，避免誤導管理員。

## [2026-12-01] - LIFF 問卷日期與時間題型新增作答區間限制設定與前後端雙重驗證
### Added & Improved (新增與優化)
- **後端 API 區間儲存正規化與作答驗證 (`backend/endpoints/liff_questionnaire.py`)**：
  - 複用 `liff_questionnaire_questions:{app_id}.condition_detail` 欄位儲存日期/時間區間 JSON（`{"enabled": true, "min": "...", "max": "..."}`），未啟用時存為空字串 `""`，無需更動資料庫 Schema 且完全向下相容舊問卷。
  - 新增 `_time_to_minutes()`、`_parse_range_config()` 與 `_validate_and_normalize_question_range()`，於 `create_survey` 與 `update_survey` 強制驗證：啟用限制時起迄皆必填、日期需為有效日曆日期、結束日期/時間不可早於開始（時間不支援跨日）。
  - 擴充 `_validate_answer()`，於答題提交時比對日期與時間是否落於設定區間內，超出範圍即回傳明確欄位錯誤訊息。
- **後台 LIFF 問卷設計介面新增區間控制項 (`frontend/src/pages/LiffQuestionnaire.jsx`)**：
  - 於題目卡片之「答案類型 + 必填」下方與「答此題後加入標籤」上方，新增條件渲染之日期區間限制與時間區間限制設定區塊（含啟用開關與開始/結束輸入欄）。
  - 時間區間設定支援 `step: 300` 與失焦自動對齊 5 分鐘刻度（`00:00`–`23:55`），與 LIFF 前台填答選單刻度對齊。
  - 切換題型時自動清空區間設定；`handleStartEdit()` 自動解析還原既有設定；`handleSubmit()` 新增起迄必填與大小防呆驗證。

## [2026-11-30] - 群發數據統計彈窗新增 LINE 官方 API 數據規範提示說明
### Improved (優化)
- **擴充群發統計提示區塊說明 (`frontend/src/components/BroadcastStatsModal.jsx`)**：
  - 將「LINE 官方互動指標」下方提示區塊外層容器由 `<Typography variant="caption">` 改為 MUI `<Box>` 搭配語意化條列清單（`<ul>/<li>`），避免 React DOM 巢狀警告並維持原深色卡片視覺風格。
  - 明確揭露 LINE 官方 API（`Get user interaction statistics` / `Get statistics per unit`）三大數據規範：**非即時統計**（發送完畢後約 1~2 小時、最長 24 小時完成統計）、**20 人互動門檻限制**（至少須有 20 位使用者產生特定互動才可能取得統計數值）與 **14 天更新視窗**（發送後持續更新 14 天，超過後系統維持最後一次抓取之歷史紀錄）。
  - 其餘前端指標卡片、後端 API 與資料庫結構均維持不變。

## [2026-11-30] - 修正訊息中心群組出現重複個人/群組聊天室問題與 Join 系統提示優化
### Fixed & Improved (修復與優化)
- **修正 `/api/users` 個人／群組分類與聚合邏輯 (`backend/app.py`)**：
  - `personal_cte` 新增 `user_id LIKE 'U%%'` 條件，搭配 `group_id IS NULL` 徹底排除 `C`/`R` 開頭的 LINE 群組與多人聊天室 ID，消除同一群組被拆分為個人與群組兩個聊天室之異常。
  - `group_cte` 與外層 `last_message`、`last_message_category`、`recent_messages` 子查詢調整為涵蓋 `group_id = u.group_id OR (group_id IS NULL AND user_id = u.group_id)`，讓過去已寫成 `group_id IS NULL` 的群組發送紀錄正確歸戶至群組預覽與時間排序。
- **修正 `/api/history/<user_id>` 群組歷史訊息查詢 (`backend/app.py`)**：
  - `is_group` 判斷新增 `str(user_id).startswith(('C', 'R'))`。
  - 群組歷史查詢 4 個分支（`after`、`before+limit`、`limit`、全量）條件皆由 `h.group_id = %s` 調整為 `(h.group_id = %s OR (h.group_id IS NULL AND h.user_id = %s))`，確保從訊息中心送出之 `sys_reply` 正常顯示於右側群組聊天室。
- **前後端群組發送 `groupid` 雙層防呆 (`frontend/src/pages/MessageCenter.jsx`, `backend/app.py`)**：
  - 前端 `sendMessage()` 針對群組聊天室發送 `/api/trigger` 時主動帶入 `groupid: selectedUser`。
  - 後端 `/api/trigger` 新增防呆，若目標 `user` 為 `C`/`R` 開頭且未帶 `groupid`，自動補齊 `data['groupid'] = target_id`。
- **優化群組 `Join` 事件顯示 (`frontend/src/pages/MessageCenter.jsx`)**：
  - 聊天室訊息區將 `category === 'join'`（原顯示為 `none`）改為置中系統提示膠囊「機器人已加入群組」（不誤顯示成員頭像），並於側邊欄預覽（`formatSidebarMessage`）與對話搜尋（`getSearchableText`）同步顯示「機器人已加入群組」；列表渲染 `key` 改為 `${u.is_group ? 'g' : 'p'}-${u.user_id}`。

## [2026-11-24] - 調整綜合數據關鍵字排行前端分頁每頁顯示筆數為 8 筆
### Improved (優化)
- **調整關鍵字統計與排行分頁筆數 (`frontend/src/pages/Statistics.jsx`)**：
  - 將 `ITEMS_PER_PAGE` 由 `20` 調整為 `8`，使「規則命中排行」與「未命中訊息排行」兩分頁均統一為每頁顯示 8 筆，縮減頁面垂直捲動長度；其餘排序、後端 `limit: 100` 上限與 CSV 全量匯出邏輯均維持不變。

## [2026-11-24] - 修正綜合數據未命中排行「建立規則」路徑錯誤與參數帶入競態覆寫
### Fixed (修復)
- **修正綜合數據跳轉至規則設計器路徑格式 (`frontend/src/pages/Statistics.jsx`)**：
  - 將「未命中訊息排行」的「建立規則」按鈕導向由 `/rule-designer?keyword=...` 修正為多機器人架構路徑 `/oa/${oaId}/ruledesigner?keyword=...`，解決 React Router 報錯 `No routes matched location` 與主畫面空白問題，並確保 `api.js` 能正確從 URL 擷取 `X-OA-ID`。
  - 同步修正「規則命中排行」點擊規則名稱的導向路徑為 `/oa/${oaId}/ruledesigner`。
- **消除規則設計器 URL `keyword` 參數帶入之非同步競態覆寫 (`frontend/src/pages/RuleDesigner.jsx`)**：
  - 改用 React Router `useSearchParams` 搭配 `pendingKeywordRef` 暫存待帶入之未命中訊息，改於 `fetchRules()` 非同步載入既有規則完成後，再一次性合併 `[newRule, ...loadedDrafts]` 並設定 `setSelectedRuleIndex(0)` 展開編輯視圖，避免草稿被後端回傳列表整包覆寫。
  - 帶入完成後自動執行 `setSearchParams({}, { replace: true })` 清除網址 `?keyword=...` 參數，防止儲存重新載入或重整頁面時重複建立草稿，並移除多餘的 `setSearchTerm(kwParam)` 以免返回列表時被搜尋條件鎖住。

## [2026-11-24] - 訊息中心頭貼快取修復與群組資訊背景熱更新修正
### Fixed & Improved (修復與優化)
- **前端頭貼元件快取與狀態機競態修復 (`frontend/src/components/UserAvatar.jsx`)**：
  - 修正 `useEffect([picUrl])` 無條件將 `status` 重置回 `'loading'` 的問題，僅在外部傳入的 `picUrl` 與目前 `imgSrc` 確實不同時才重新載入。
  - 引入 `imgRef` 並於掛載與 `imgSrc` 變更時主動檢查 `imgRef.current.complete && imgRef.current.naturalWidth > 0`，徹底解決切換「全部 / 個人 / 群組」頁籤重掛載或刷新後命中瀏覽器快取導致頭貼永久消失（`opacity: 0`）的異常。
- **後端背景執行緒多租戶 DB 連線與 Token 傳遞修復 (`backend/db_utils.py`, `backend/endpoints/customers.py`, `backend/app.py`)**：
  - `db_utils.py`：`get_db_connection()` 存取 Flask `g` 物件前加上 `has_app_context()` 保護，杜絕背景執行緒拋出 `RuntimeError: Working outside of application context.`。
  - `customers.py`：`sync_group_summary_info()` 擴充支援明確傳入租戶 `db_url` 與 `token`（未傳入時自動透過 `get_tenant_db_url` / `get_line_token` 解析，嚴禁誤連主庫），並新增 5 分鐘冷卻快取（`_group_summary_sync_cooldown`）防範重複呼叫 LINE API；同步新增 `sync_missing_groups_batch()` 支援單一背景執行緒批次補齊（單次上限 10 個群組）。
  - `app.py`：`get_user_history()` 與 `get_users_list()` 啟動背景執行緒前均先於主執行緒擷取租戶 `db_url` 與 `line_token` 傳入。
- **左側群組列表非同步熱更新與移除外部預設圖 (`backend/app.py`)**：
  - `get_users_list()` 維持零同步外部 HTTP 阻塞原則，於回傳前偵測仍為預設名稱且未退群的 `C` 開頭群組，交由單一背景守護執行緒非同步補齊真實群組名稱與頭貼。
  - 移除 SQL 中群組查無 `pic` 時的 flaticon 外部靜態圖網址 fallback，改回傳空字串 `''`，交由前端 `<UserAvatar isGroup={true} />` 統一呈現經典黃色群組圖示。

## [2026-11-23] - 修正離開圖文選單編輯後再次進入底圖消失問題
### Fixed (修復)
- **離開編輯視圖同步清理狀態 (`frontend/src/pages/RichMenu.jsx`)**：
  - 於 `handleBackToList` 確認離開返回列表前，同步執行 `setCurrentGroup([])`、`setBackgroundImage(null)` 與 `setSelectedAreaIndex(null)`。
  - 解決離開已發佈選單編輯畫面後再次進入同一張選單編輯時，因 `currentMenu` 依賴值未變更導致自動載圖 `useEffect` 未觸發、畫布底圖消失變為「請上傳底圖」空白畫面之問題。

## [2026-11-23] - 圖文選單熱更新遷移等待圓圈動畫與前端輪詢同步
### Added & Enhanced (新增與優化)
- **前端熱更新遷移等待與自動輪詢確認 (`frontend/src/pages/RichMenu.jsx`)**：
  - 於 `publishGroupToLine` 發佈過程中收集所有被替換的 `oldRichMenuIds`。
  - 切回選單列表後，若包含舊選單替換，先隱藏尚未清理完成的選單卡片並呈現全螢幕圓圈旋轉動畫遮罩（`<LoadingSpinner fullScreen={true} />`），避免使用者在背景遷移期間誤觸其他按鈕或看到舊選單殘影（`ID: xxxxxxxx`）。
  - 透過 `useEffect` 每 1.5 秒呼叫 `GET /richmenu/`（帶 `{ _bypassCache: true }` 繞過前端快取），直到確認所有 `oldRichMenuIds` 均已自 LINE 官方清單消失後，自動繞過快取重抓最新列表並結束動畫。
  - 內建 30 秒逾時保護與元件卸載計時器清理（Cleanup），確保異常情境不卡死、切換頁面不殘留背景輪詢。

## [2026-11-23] - 修正圖文選單 Metadata 刪除 500 錯誤（補齊 `get_db_connection` 局部匯入）
### Fixed (修復)
- **補齊 `delete_rich_menu_metadata` 之資料庫連線匯入 (`backend/endpoints/richmenu.py`)**：
  - 於 `delete_rich_menu_metadata(id)` 函式內部補齊局部匯入 `from db_utils import get_db_connection`。
  - 解決刪除納管於資料庫之圖文選單（`DELETE /api/richmenu/metadata/<id>`）時，因未定義 `get_db_connection` 拋出 `NameError` 導致 HTTP 500 錯誤之問題。

## [2026-11-20] - 修正圖文選單相依性檢查資料庫主鍵與編輯畫面防呆（防崩潰黑屏）
### Fixed (修復)
- **修正相依性檢查之自動旅程關聯 SQL (`backend/utils/dependency_checker.py`)**：
  - 修正第 133 行中 `projects` 資料表關聯主鍵由 `p.id` 改為 `p.project_id`。
  - 解決刪除圖文選單時因 `UndefinedColumn: column p.id does not exist` 導致 500 內部伺服器錯誤之問題。
- **前端圖文選單編輯視圖防呆與健全化 (`frontend/src/pages/RichMenu.jsx`)**：
  - 於 `handleEditMenu` 解析中繼資料時補齊預設值（`size` 預設為 `2500 x 1686`、`areas` 預設為 `[]`），避免載入歷史結構不全選單時拋錯。
  - 於畫布外框尺寸（`width`/`height`）、區塊列表（`areas.map`）、區塊計數與拖曳計算全面加入安全防呆（如 `(currentMenu?.size?.width || 2500) * scale`），徹底解決點擊編輯後整頁黑屏崩潰問題。

## [2026-11-20] - 修正圖文選單刪除 500 錯誤（ImportError 與租戶連線取得）
### Fixed (修復)
- **修正 `delete_rich_menu` 內部錯誤匯入 (`backend/endpoints/richmenu.py`)**：
  - 移除第 426 行函式局部之 `from db_utils import get_tenant_conn` 錯誤匯入，改為直接使用該檔案頂層（第 85 行）已封裝之模組內部 `get_tenant_conn()`。
  - 解決呼叫 `DELETE /api/richmenu/<richMenuId>` 時拋出 `ImportError: cannot import name 'get_tenant_conn' from 'db_utils'` 導致 500 錯誤之問題。
- **維持資料庫 UUID 查詢規格**：
  - 維持直接透過 `rich_menu_id` 查詢 `ui_uuid`，不增設多餘回退機制，確保資料庫約束與相依性檢查正常運作。
  - 保證後續 `check_and_clear_dependencies` 相依性清除與 LINE 官方 API (`requests.delete`) 刪除流程順暢執行。

## [2026-11-17] - 訊息中心群組聊天室完整升級（真實群組/成員名稱與頭像、快取優先、防破圖自動修復）
### Added & Enhanced (新增與優化)
- **群組資訊取得與 Private_var 持久化快取 (`backend/endpoints/customers.py`, `backend/app.py`)**：
  - 新增 `sync_group_summary_info(app_id, group_id, force=False)`：透過 LINE Messaging API `GET /v2/bot/group/{groupId}/summary` 取得真實 `groupName` 與 `pictureUrl`，持久化寫入 `Private_var:{app_id}`（`name` 與 `pic`）。
  - 新增專屬刷新端點 `POST /api/customers/group/<group_id>/refresh-summary` 支援手動與按需熱刷新。
  - 在 `get_user_history()` 載入群組對話時，以背景執行緒（Background Thread）異步調用 `sync_group_summary_info`，完全不阻塞查詢回應。
  - 完善防呆機制：若機器人已退群（LINE 回傳 404）或請求失敗，嚴格保留現有 DB 快取，切勿覆蓋為空。
- **群組未加好友成員 Profile 專用獲取 (`backend/endpoints/customers.py`)**：
  - 擴充 `POST /api/customers/<user_id>/refresh-profile` 支援傳入 `group_id`。
  - 當處於群組情境（`group_id.startswith('C')`）時，改用群組專用成員端點 `GET /v2/bot/group/{groupId}/member/{userId}` 取得暱稱與頭貼，避開一般 Profile API 的 404 限制，持久化至 `Private_var` 後由現有 `LEFT JOIN LATERAL` 自動高效帶出。
- **後端用戶列表 SQL 移除硬編碼快取優先 (`backend/app.py`)**：
  - 修改 `get_users_list()` 之 SQL 投影：將原先寫死之 `'群組(' || RIGHT(...) || ')'` 與固定圖片網址，改為優先 `COALESCE` 讀取 `Private_var` 中群組的 `name` 與 `pic`，若無資料才 fallback 至預設字串與網址，保證列表查詢維持毫秒級零阻塞。
- **前端 `<UserAvatar>` 與訊息中心 UI 升級 (`frontend/src/components/UserAvatar.jsx`, `frontend/src/pages/MessageCenter.jsx`)**：
  - `<UserAvatar>` 新增 `isGroup` 與 `groupId` props；當為群組時預設呈現經典黃色圓形圖示，有自訂圖片時渲染真實大頭貼；破圖時智能分流呼叫群組 summary 或成員 profile 刷新端點。
  - 左側列表與 Header 解除強制 SVG 遮蔽，無縫呈現真實群組頭像與「群組」、「已退群」徽章。
  - 對話氣泡發話成員頭貼傳入 `groupId`，確保未加好友成員頭貼破圖時可自動刷新修復。

## [2026-11-17] - 5014 資料庫 bot1 / bot2 缺失資料表建立與新版擴充欄位補齊
### Added & Enhanced (新增與優化)
- **補齊 bot2 缺失之群發廣播核心資料表 (`140.138.176.197:5432/5014`)**:
  - 建立 `"broadcast_line_stats:bot2"`：包含 `broadcast_id` (PK), `delivered`, `unique_impression`, `unique_click`, `unique_media_played`, `unique_media_played_100_percent`, `fetched_at`。
  - 建立 `"broadcast_recipients:bot2"` 與對應之序列器 `"broadcast_recipients:bot2_id_seq"`：包含 `id` (PK, Serial), `broadcast_id`, `user_id`, `send_status` (預設 'sent'), `sent_at`。
  - 補齊後 `bot1` 與 `bot2` 均達到完整的 23 張標準商案規格表格（總數由 45 張增至 47 張）。
- **補齊商案表格新版擴充欄位**:
  - `"broadcasts:bot2"`：補齊 6 個新版廣播排程與受眾鎖定欄位（`sent_recipient_count`, `statistics_updated_at`, `locked_recipients`, `request_id`, `custom_aggregation_unit`, `audience_mode`）。
  - `"liff_questionnaires:bot2"`：補齊 4 個新版問卷旅程跳轉欄位（`finish_tags`, `finish_journey`, `finish_menu`, `target_group_id`）。
  - `"rich_menu_metadata:bot1"` & `"rich_menu_metadata:bot2"`：補齊 2 個新版圖文選單分群與 UI 識別欄位（`group_id`, `ui_uuid`）。
- **遷移與驗證腳本**:
  - 新增 `backend/scripts/migrate_patch_bot1_bot2_schema.py` 採單一 Transaction 交易原子性執行。
  - 新增 `backend/scripts/verify_bot1_bot2_patch.py` 自動驗證表格結構、約束、序列與現有業務資料完整性。


## [2026-11-16] - 已發佈圖文選單無縫熱更新架構（先建後刪＋非同步用戶遷移＋尺寸防呆）
### Added & Enhanced (新增與優化)
- **圖文選單熱更新後端端點擴充 (ackend/endpoints/richmenu.py)**:
  - 新增 POST /<newRichMenuId>/copy-image/<oldRichMenuId> 複製底圖端點，優先讀取 _IMAGE_CACHE 快取，無快取則自動從 LINE 下載舊圖並上傳至新選單。
  - 增加選單解析度比對防呆：若新舊選單 size 不一致且未提供新圖片，強制回傳 400 Bad Request (size_mismatch)，避免圖片尺寸不符之錯誤。
- **全數非同步遷移背景任務 (sync_migrate_rich_menu_users)**:
  - 用戶轉移一律改由背景執行緒非同步處理，消除大量用戶連續 ulk/link 造成的前端 HTTP 504 請求逾時風險。
  - 自動遷移 Private_var 個人選單綁定用戶（每 500 人一批呼叫 LINE ulk/link 並同步 UPDATE 資料庫）。
  - 自動同步更新 OAConfig.other_settings['rich_menu_mappings']。
  - 若為 
estricted 標籤選單，背景觸發 ulk_check_and_update_rich_menu 重新校驗標籤。
  - 自動檢測並轉移 LINE Alias。
  - 保留 3 秒安全緩衝時間後安全刪除 LINE 舊選單（不調用 check_and_clear_dependencies，確保法則綁定完整）。
- **前端已發佈選單無縫編輯與防呆 (rontend/src/pages/RichMenu.jsx)**:
  - 列表卡片按鈕統一切換為「編輯」，handleEditMenu 解除 iewOnly 鎖定，相容原生選單還原 switch_rm|。
  - alidateCurrentGroup 增加選單尺寸變更檢驗，尺寸變更強制要求上傳新底圖。
  - publishGroupToLine 支援沿用舊圖時呼叫 /copy-image 端點。
  - 編輯已發佈選單時頂部標題呈現「編輯已發佈選單」，隱藏草稿儲存按鈕，主按鈕動態呈現「更新並發佈至 LINE」。
  - 增加離開／返回列表二次確認防呆彈窗，避免未儲存變更誤觸遺失。

## [2026-11-16] - 標籤傳輸與儲存純文字格式對齊 (對齊外部機器人與消除重複髒資料)
### Improved & Fixed (優化與修復)
- **前端標籤傳輸格式對齊外部機器人 (`frontend/src/pages/MessageCenter.jsx`)**：
  - 調整 `handleAddTag`：取消將標籤包裝為 Python List 陣列字串（`['aaa']`）之傳輸邏輯，改為針對每個標籤以純文字格式獨立發送 `set_tag|${tagName}`，使用 `Promise.all` 併發發送，格式完全對齊外部機器人服務（Line Bot Socket）。
  - 保留 `handleDeleteTag` 原有行為，持續發送純文字指令 `del_tag|${tagName}`。
- **後端入庫去殼清洗與歷史髒資料淨化 (`backend/app.py`)**：
  - 在 `/api/trigger` 處理 `set_tag|` 時，全面支援純文字格式標籤解析，並對 `tag_list` 進行去引號與括號之元素級清洗。
  - 在讀取 `Private_var` 既有標籤 `existing_tags` 時，加入元素級去殼清洗防禦，自動清除歷史殘留之字串化括號與引號（如 `"['aaa']"`），杜絕去重失效所造成的 `["['aaa']", 'aaa']` 髒資料重複儲存問題。
  - 同步確保 `tag_meta:{t}` 記錄與 Rich Menu 分配判定皆以乾淨純字串觸發。

## [2026-11-16] - 訊息中心前端標籤正規化解析修復 (消除雙重標籤與括號引號問題)
### Improved & Fixed (優化與修復)
- **訊息中心前端標籤解析正規化 (`frontend/src/pages/MessageCenter.jsx`)**：
  - 封裝共用標籤正規化函式 `normalizeTagString`，支援將 Python 陣列字串（如 `"['aaa']"`、`"['aaa', 'bbb']"`）、逗號或管線分隔符號徹底拆解為純標籤名陣列，並去除最外層方括號、單雙引號及無效空值。
  - 修復 `fetchUsers` 收到伺服器資料時，因字串未拆解導致「10 秒樂觀新增護欄」重複追加純文字標籤的 Bug，徹底消除畫面上同時出現 `['aaa']` 與 `aaa` 雙重標籤的問題。
  - 將 `getCurrentUserTags` 與 `fetchAvailableTags` 同步收斂使用 `normalizeTagString`，確保用戶卡片、聊天室頂部標籤列與左側標籤篩選清單皆一致呈現乾淨的純文字標籤。


## [2026-11-12] - 訊息中心「群組」與「個人」聊天室獨立管理功能與 Docker 部署設定校正
### Added & Improved (新功能與優化)
- **Docker 容器部署配置與反向代理 Port 對齊 (`frontend/nginx.conf`, `backend/Dockerfile`, `.env`)**：
  - 修復 `frontend/nginx.conf` 中 `/api` 反向代理目標至 `http://backend:9017`（原寫死為 5000 導致 502 Bad Gateway）。
  - 同步將 `backend/Dockerfile` 之 `EXPOSE` 埠號校正為 `9017`，確保前後端容器內部網路通信完全一致。
  - 補齊根目錄 `.env` 基礎環境變數設定檔，保障 `docker compose up` 平穩無損構建啟動。
- **後端 API 支援群組對話與 LEFT JOIN LATERAL 樞紐查詢 (`backend/app.py`)**：
  - `GET /api/users`：新增 `type=all|personal|group` 篩選參數（預設為 `all` 向下相容）；移除硬編碼 `WHERE user_id LIKE 'U%'` 限制；個人以 `group_id IS NULL` 聚合判定，群組以 `group_id IS NOT NULL` 聚合判定並標記 `is_group: true`；群組名稱預設顯示 `群組(後6碼)`，整合 `is_left` 退出狀態探測。
  - `GET /api/history/<id>`：自動辨識個人私聊與群組聊天室。若為群組，全面採用 PostgreSQL `LEFT JOIN LATERAL` 於單一 SQL 內完成發話成員 `Private_var` 姓名 (`sender_name`) 與頭像 (`sender_pic`) 之逐列關聯樞紐（Pivot），徹底杜絕 N+1 查詢瓶頸（$O(1)$ 複雜度）。
  - `POST /api/trigger`：發送目標為群組 ID 時，檢驗群組是否為退群 (Leave) 狀態，若已退群則阻擋發送並回傳 400，防止 LINE API 拋出異常。
- **前端訊息中心頁籤與群組互動升級 (`frontend/src/pages/MessageCenter.jsx`, `frontend/src/components/TagInput.jsx`)**：
  - 側邊欄頂部新增「全部 / 個人 / 群組」頁籤切換，點擊即時傳遞 `type` 至後端分流檢索。
  - 側邊欄項目視覺化區隔：群組項目顯示黃色圓底群組圖示 (`Users`) 與 `群組` 徽章，退群對象顯示 `已退群` 徽章。
  - 對話視窗 Header：群組聊天室隱藏個人標籤展示，將右上方「標籤管理」（`TagInput` 與按鈕）置為停用（Disabled）狀態，提示「群組模式不支援標籤」。
  - 對話訊息氣泡：群組聊天室內成員發言氣泡上方清楚標示成員頭像與暱稱 (`m.sender_pic`, `m.sender_name`)。
  - 退群防呆機制：當檢測到群組處於退群狀態 (`is_left: true`) 時，訊息輸入框與發送按鈕直接停用並以紅色警告條提示「已退出該群組，無法發送訊息」。

## [2026-10-12] GitHub 圖片上傳 EOF 讀取修復與電腦版 LIFF 問卷提示「請使用LINE開啟此連結」
- **GitHub 圖片上傳端點串流 EOF 缺陷修復 (`backend/endpoints/upload.py`, `frontend/src/pages/LiffQuestionnaire.jsx`)**:
  - **根本原因排除**：修復在 `POST /api/upload/github` 上傳問卷底圖或圖文訊息時遭遇 HTTP 400 錯誤之問題。原先程式碼在初步驗證 Magic Bytes 讀取檔案流後，於 `try` 區塊重複呼叫 `file_content = file.read()`，因未執行 `seek(0)` 導致讀取指針已在 EOF 而讀入空內容，觸發防偽冒型態判定失敗回傳 400。
  - **單次讀取與前端錯誤可視化**：移除重複讀取與多餘驗證區塊，直接沿用已驗證之 `file_content` 進行 Base64 編碼上傳；前端 `LiffQuestionnaire.jsx` 上傳底圖失敗時回顯後端具體訊息。
- **電腦版 LIFF 問卷主動環境攔截與友善畫面 (`YZUIRL/liff_questionnaire/index.html`)**:
  - **桌面環境精準檢測**：封裝 `isDesktopBrowser()`，整合 `liff.isInClient()` 與 User-Agent 行動裝置特徵偵測，精準判定是否為桌面電腦/PC 瀏覽器（非手機 LINE App）。
  - **專屬攔截提示**：桌面環境開啟問卷時立即中斷後續 API 請求與 LINE Web 登入導向，呈現深色主題卡片並明確提示「**請使用LINE開啟此連結**」，輔以「📋 複製問卷連結」一鍵複製功能。

## [2026-10-12] 關鍵字回覆啟用狀態與 history 欄位徹底解耦 (修復非關鍵字指令被誤標 False)
- **問題根因排除與侵入性自癒全面移除 (`backend/endpoints/rule_designer.py`)**:
  - **根本原因排除**：修復先前在 `list_rules` 中因誤將 `history = False` 當作停用規則而對資料表動態執行 `UPDATE check = ['False']` 的邏輯。在 Line-Bot-Main 系統規範中，`history` 僅代表「是否將對話紀錄寫入對話歷史紀錄表」，系統內建大量除錯/測試指令（如 `gid`, `gpush`, `timer`, `cache`, `iter`, `DB`, `getTable`, `delTable` 等共 33 筆指令）原生即為 `history = False`。此錯誤邏輯導致管理者開啟 9014 bot1 後台時，所有 `history == False` 的系統指令之 `check` 欄位被全域覆寫為 `['False']` 而遭阻斷。
  - **純讀取冪等性與解耦**：徹底移除 `list_rules` 中的遍歷覆寫更新，確保讀取 API 具備純讀取冪等性；移除 `create_rule` 與 `update_rule` 中依據 `history` 強制複寫 `check` 陣列的代碼，雙欄位完全解耦。
- **前端啟用狀態單一判定依據與操作隔離 (`frontend/src/pages/RuleDesigner.jsx`)**:
  - **解耦 isRuleEnabled**：修改 `isRuleEnabled(rule)` 函式，判定規則是否啟用 100% 依據 `!checks.some(c => String(c).trim().toLowerCase() === 'false')`，不再核對 `rule.history !== false`。
  - **操作隔離**：在 `handleToggleRuleEnabled` 與 `handleSaveRow` 中切換啟用/停用時，僅針對 `check` 陣列追加或移除 `'False'`，保留並尊重規則原本的 `history` 設定。
- **線上受影響指令精準還原與快取重載**:
  - 連線至 5014 資料庫 `"Q_bank:bot1"`，比對標準題庫對 33 筆受影響的系統指令精確剔除誤標的 `'False'`（包括精準還原 `id=2` 的 `['m.api_index<0']`、`id=42` 的 `["check_in('test_qa_01')"]`、`id=43` 的 `["check_in('NonExistTAG')==False"]` 等原生條件），並透過 WebSocket 發送 `SQL|True` 即時熱重載完成修復。

## [2026-10-12] 關鍵字回覆主鍵序列同步自癒防禦 (Q_bank:pkey 重複鍵修復) 與 LIFF 問卷日期題型深色排版優化
- **關鍵字回覆主鍵序列自癒防禦與 UniqueViolation 重試機制 (`backend/endpoints/rule_designer.py`)**:
  - **根本原因排除**：修復當資料表（如 `Q_bank:bot1`）曾有手動指定 id 插入（如歡迎訊息建立、歷史資料匯入）時，PostgreSQL 序列 (`Q_bank:bot1_id_seq`) 未同步推進，導致透過 `create_rule` 新增關鍵字規則時 `nextval` 產出已存在的 id，拋出 `duplicate key value violates unique constraint "Q_bank:bot1_pkey"` (Key id=6 already exists) 儲存失敗之問題。
  - **自癒序列校正機制**：新增 `sync_table_sequence(cur, table_name)` 函式，整合 `pg_get_serial_sequence` 反射與 `information_schema.columns` 的 `column_default` 解析，確保將序列值校正至大於等於 `MAX(id)`。
  - **全鏈路序列校正與衝突自動重試**：於 `list_rules` 載入時自動無感校正並立即執行 `conn.commit()`（防止連線關閉時回滾）、`create_rule` 插入前強制校正，並在捕捉到 `IntegrityError` (UniqueViolation) 時動態以 `forced_id = MAX(id) + 1` 強制指定 id 插入並重試，搭配 `create_follow_rule` 與歡迎訊息插入後同步校正。序列探測擴展相容冒號與底線互換命名（如 `Q_bank:bot1_id_seq` 與 `Q_bank_5013_id_seq`），徹底終結主鍵衝撞問題。
- **LIFF 問卷日期題型深色模式適配與防溢出排版優化 (`YZUIRL/liff_questionnaire/index.html`)**:
  - **徹底消除白色日期控制項與容器溢出**：針對行動裝置（iOS/Android/LINE In-App Browser），為原生 `<input type="date">` 加入 `color-scheme: dark;` 與 `-webkit-appearance: none;`，將日曆小圖示反轉為亮色，防止瀏覽器渲染淺色白色控制項；為 `.question-card` 與外層容器加入 `min-width: 0; max-width: 100%; box-sizing: border-box; overflow: hidden;`，根除 Flexbox 內部 intrinsic width 撐爆題目框框之排版缺陷。
  - **快捷操作與即時反饋**：封裝 `.date-picker-wrapper` 元件，加入「📅 填入今天日期」快捷按鈕與即時已選日期徽章（含星期幾換算），打造極致行動端填寫體驗。

## [2026-10-12] 關鍵字回覆儲存設定 PostgreSQL 陣列型別修復與 LIFF 時間題型手機友善 UI 升級
- **關鍵字回覆儲存設定陣列型別修復與錯誤透明化 (`backend/endpoints/rule_designer.py`, `frontend/src/pages/RuleDesigner.jsx`)**:
  - **根本原因排除**：修復關鍵字回覆儲存時，因 `information_schema` 探測未納入 `udt_name`（`_text`）導致 `check` 陣列被錯誤降階為純純量字串，引發 PostgreSQL `malformed array literal: "False"`（HTTP 500）導致儲存失敗之異常。
  - **強制陣列防禦**：引入 `is_array_column`，強制將已知陣列欄位（`check`, `content`, `state_in`, `msg_rpy`, `ans`）與底線開頭的陣列型態一律正規化為 Python `list`，交由 psycopg2 原生序列化為 PostgreSQL Array。
  - **Sensor 規則同步防禦**：修正成對之 `Sensor` 規則比對條件（`content`, `state_in`）型態，確保雙軌更新原子性與成功率。
  - **前端提示透明化**：前端 `RuleDesigner.jsx` 於非 400 例外時完整顯示後端回傳之錯誤訊息，並優化 `handleToggleRuleEnabled` 即時儲存之狀態傳遞，杜絕非同步競爭。
- **LIFF 問卷時間題型行動端 UI 體驗升級 (`YZUIRL/liff_questionnaire/index.html`)**:
  - **徹底消除鍵盤輸入**：針對行動裝置（iOS/Android/LINE WebView）最佳化時間選取元件，捨棄可能喚起數字鍵盤手動輸入的手機相容性問題。
  - **原生雙選單滾輪 UI**：設計小時（00~23）與分鐘（00~59）雙下拉選取器，在手機上自動喚起原生滑動滾輪（Wheel Picker），手指一滑即可輕鬆選定時間。
  - **智慧快捷操作**：新增「⏱️ 填入現在時間」一鍵代入按鈕與即時已選時間高亮預覽，100% 防呆且維持標準 24 小時制 `HH:MM` 答案結構。

## [2026-10-12] 圖文選單文字框擴展為多行與修復關鍵字回覆啟用狀態判定
- **圖文選單傳送文字動作文字欄擴展為多行文字框 (Issue #40, `frontend/src/pages/RichMenu.jsx`, `frontend/src/index.css`)**:
  - 將動作類型為「傳送文字」(`message`) 的單行文字輸入框 (`<input type="text">`) 升級為多行文字框 (`<textarea rows={4}>`)。
  - 支援使用者於圖文選單點擊動作中設定多行文字或段落，具備縱向自由拉伸 (`resize: vertical`)、自然行高排版與 300 字上限即時字數計數器。
  - 全域樣式加入 `textarea:focus` 聚焦樣式，確保外觀視覺風格與全站輸入元件維持一致。
- **關鍵字回覆啟用狀態判定與 Line-Bot-Main 匹配邏輯修復 (Issue #39, `frontend/src/pages/RuleDesigner.jsx`, `backend/endpoints/rule_designer.py`)**:
  - **問題根因**：簡易模式關鍵字回覆「啟用狀態」勾選原先僅綁定 `history` 欄位，而 `history` 在 Line-Bot-Main 核心架構中僅代表是否將互動寫入聊天紀錄，導致已停用的關鍵字在 LINE 上依然會被觸發並回傳訊息。
  - **條件式阻斷架構**：依據 Line-Bot-Main 規則命中先決條件 `check_check(m, rule['check'])`，停用關鍵字時將 `'False'` 注入 `check` 條件清單，使其執行求值必然為 `False` 而完全跳過匹配；啟用關鍵字時自 `check` 清單中安全移除 `'False'`。
  - **前端狀態雙向綁定與防護**：於 `RuleDesigner.jsx` 新增 `isRuleEnabled` 狀態判定與 `handleToggleRuleEnabled` 批次切換函式，更新列表快速切換核取方塊與編輯頁面開關，並確保修改生效日期與每日時段時不遺失停用狀態。
  - **後端主動式資料同步與歷史數據自動修復**：於 `backend/endpoints/rule_designer.py` 的 `create_rule` 與 `update_rule` 強制同步 `check` 與 `history`（同步維護成對之 `Sensor` 規則）；於 `list_rules` 載入 Q_bank 時自動辨識歷史停用但 `check` 未含 `'False'` 之規則並動態修復與觸發 WebSocket SQL 重載。

## [2026-10-12] LIFF 問卷文字題型支援換行與新增時間 (HH:MM) 答題類型
- **後端時間題型校驗與條件支援 (`backend/endpoints/liff_questionnaire.py`)**:
  - 於 `_validate_answer` 函式新增 `time` 題型與 `condition_type == '8'` 驗證邏輯，強制校驗格式需符合 24 小時制 `HH:MM`。
  - 確保多行文字（含 `\n` 換行）能完整無損寫入資料庫明細表與匯出至 CSV。
- **後台問卷題型選單與作答呈現優化 (`frontend/src/pages/LiffQuestionnaire.jsx`)**:
  - 題目答案類型選單新增「時間」(`time`)，建立與編輯問卷時自動將條件類型映射為 `condition_type: '8'`。
  - 作答狀況檢視對話框答案欄位加入 `whiteSpace: 'pre-wrap'` 與 `wordBreak: 'break-word'`，精準保留並呈現填寫者輸入之換行段落。
- **填寫端網頁體驗升級 (`YZUIRL/liff_questionnaire/index.html`)**:
  - 文字題型全面升級為 `<textarea class="input-text" rows="3">` 多行輸入框，支援自然換行輸入。
  - 新增「時間」題型分支，渲染原生 `<input type="time" class="input-date input-time">` 輪播選取器，並於前端送出前進行即時格式驗證。

## [2026-10-06] 修復 LIFF 問卷提交答案格式驗證與題型條件解耦
- **後端答案格式驗證防禦 (`backend/endpoints/liff_questionnaire.py`)**:
  - 修復 `_validate_answer` 函式中題型 (`answer_type`) 與條件型態 (`condition_type`) 過度耦合的問題。
  - 當題目類型為純文字 (`answer_type == 'text'`) 且非字數長度限制 (`condition_type == '4'`) 時，保護其不受資料庫殘留的 `condition_type`（如 2:數字, 3:單選, 5:手機, 6:Email, 7:日期）影響，避免使用者在一般文字框填入文字時被強制套用日期或特定格式校驗而回傳 400 錯誤。
- **後台問卷題型儲存邏輯修復 (`frontend/src/pages/LiffQuestionnaire.jsx`)**:
  - 修復儲存題目時的 `condition_type` 三元運算邏輯。當題目為文字型態 (`text`) 且非字數限制時，強制重置 `condition_type` 為 `'1'`，根除管理員在後台切換題型後殘留舊題型代碼的潛在問題。
- **前端填寫網頁錯誤提示優化 (`liff_questionnaire/index.html`)**:
  - 當後端校驗失敗回傳 400 及 `fields` 物件時，前端精準解析出錯之題目名稱與原因（如「第 3 題 (拍攝時間): 日期格式需為 YYYY-MM-DD」），並自動標註紅字、滾動至該題卡片，替換原先模糊的單一 alert 提示。
- **線上資料庫數據修復 (`xiaoyou_test` / Survey ID: 44)**:
  - 修正第 3 題「拍攝時間」之 `condition_type` 為 `'1'`；修正第 2 題「拍攝日期」為 `date`；修正第 6 題「影片類型」為 `single_choice`，立即排除線上填寫被阻擋之異常。

## [2026-10-06] LIFF 問卷完成 Sensor 事件擴充 survey_key 格式
- **LIFF 問卷提交完成事件 (`backend/endpoints/liff_questionnaire.py`)**:
  - 依「方案 A」規範將 WebSocket 發送之 `Sensor` 事件訊息格式擴充為：`Liffquestionnaire|<survey_key>|<存在資料庫的id>|<答案1>|<答案2>|.....`。
  - 將 `<survey_key>`（問卷唯一鍵值）作為事件訊息的第 1 個參數注入，並防呆過濾特殊字元 `|` 為 `/`。
  - 使 Line Bot 核心或 Q_bank 法則能依據單一問卷識別碼進行精準匹配與條件分流（如 `Liffquestionnaire|<survey_key>|*`），大幅提升問卷與機器人自動化互動的彈性。

## [2026-10-02] LIFF 問卷完成後自動發送 Sensor 事件通知官方帳號
- **LIFF 問卷提交完成事件 (`backend/endpoints/liff_questionnaire.py`)**:
  - 於 `public_submit_response` 端點中，在資料庫事務 `conn.commit()` 正式提交後，新增透過 WebSocket 發送 `Sensor` 事件邏輯。
  - 事件字串格式：`Liffquestionnaire|<存在資料庫的id>|<答案1>|<答案2>|.....`。
    - `<存在資料庫的id>`：直接提取 `liff_questionnaire_responses` 表中本次提交的主鍵流水號 `response["id"]`。
    - `<答案1>|<答案2>|...`：嚴格依照問卷題目題號順序提取作答內容，非必填未作答欄位自動保留空字串，並防呆替換使用者答案內的管道符號（`|` 替換為 `/`），防止官方帳號伺服器以 `split('|')` 解析時長度錯位。
  - 使用 `utils.socket_utils.send_socket_event` 發送，支援根據 `botAppName` / `OAConfig` 動態定址與 HMAC-SHA256 安全簽章。

## [2026-09-21] 資安 CIA 與 OWASP Top 10: 2025 全面性弱點修復與防禦強化
- **身分鑑權與金鑰安全 (`backend/auth.py`, `backend/config.py`, `backend/app.py`)**:
  - 徹底停用廢棄且寫死固定帳密 `admin/admin` 之 `/api/login` 路由（回應 HTTP 410 Gone），強制全站後台身分驗證統一收斂至 Google OAuth 2.0 (OWASP A07:2025 / A02:2025)。
  - 升級 `SECRET_KEY` 回退機制，當環境變數未提供時，不再使用靜態可預測之 `'dev_secret_key'`，改由 `secrets.token_urlsafe(32)` 生成高熵動態運行密鑰，防禦 JWT 偽造提權 (OWASP A04:2025)。
  - 敏感鑑權例外資訊脫敏，解密失敗不回傳內部例外細節。
- **存取控制與開放重定向防護 (`backend/app.py`)**:
  - 強化 `/api/redirect` 轉址驗證，採用 `urllib.parse.urlsplit` 檢驗 Scheme 僅限 `http/https`，阻擋 `javascript:` 等偽協定；阻擋 `//` 開頭之協議相對跳轉；檢測並阻擋 `\r` 與 `\n`，杜絕 CRLF 注入與開放重定向攻擊 (CWE-601, OWASP A01:2025)。
  - 全域注入安全性 HTTP 標頭 (`X-Content-Type-Options: nosniff`, `X-XSS-Protection: 1; mode=block`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`)，強化瀏覽器端防護 (OWASP A02:2025)。
  - 掛載全域 500 與例外處理器，非預期錯誤由內部詳細記錄，向客戶端回傳標準脫敏 JSON 訊息，避免暴露 Traceback (OWASP A10:2025)。
- **檔案上傳完整性防偽 (`backend/endpoints/upload.py`)**:
  - 引入 `werkzeug.utils.secure_filename` 消除檔名路徑穿越 (`../`) 威脅。
  - 強制副檔名白名單驗證（僅允許 `.png, .jpg, .jpeg, .gif, .webp`）。
  - 新增前導 Magic Bytes 檔案特徵檢查，嚴防攻擊者將惡意腳本改名偽裝為圖檔上傳至 CDN (OWASP A05:2025 / A08:2025)。
  - 例外捕獲脫敏，保護系統內部錯誤訊息。
- **權限防呆與管理員可用性保護 (`backend/endpoints/admin.py`)**:
  - 管理者刪除防呆：嚴格禁止管理員於後台刪除當前登入之自身帳號。
  - 系統可用性鎖死防護：當系統僅存最後一位管理員時，嚴格禁止刪除或降權，維護系統核心管理能力之連續可用性 (OWASP A06:2025)。

## [2026-09-14] 關鍵字回覆圖文訊息防呆強化與儲存按鈕機制 (Issue #38)
- **前端圖文訊息編輯器 (`frontend/src/components/FlexMessageEditor.jsx`)**:
  - 新增 `showFooter` 與 `onConfirm` 屬性支援手動確認模式。手動模式下抑制背景 auto-save 即時向父層同步未驗證內容。
  - 於彈窗底部固定新增操作列（「取消」與「完成並儲存」按鈕），並在左側即時呈現驗證錯誤提示橫幅 (`AlertCircle`)。
  - 啟用並增強 `validateCards()` 防呆機制：嚴格檢查卡片圖片網址、選項型標題/說明文字、按鈕名稱、傳送訊息回傳文字、連結網址不得為空；若有任何欄位未填妥，即時報錯並阻擋關閉與儲存。
- **關鍵字回覆頁面 (`frontend/src/pages/RuleDesigner.jsx`)**:
  - 圖文訊息彈窗啟用手動確認模式 (`showFooter={true}`)，點擊「取消」或右上角 `X` 時不保留未確認的暫存修改，點擊「完成並儲存」通過防呆後才正式寫入訊息列表。
  - 於外層回應訊息列表的 `handleSaveMsgModal` 中補齊 `FlexSendMessage` 的資料結構防呆檢驗，避免不完整 Flex 訊息被儲存至規則。
- **後端規則驗證 (`backend/endpoints/rule_designer.py`)**:
  - 在 `validate_rule` 函式中擴充對 `msg_rpy` 陣列內所有 `FlexSendMessage` 的深層檢驗，防止空的按鈕動作、連結或回傳文字寫入資料庫，徹底杜絕 LINE 送出空訊息錯誤。

## [2026-09-03] 訊息中心支援動態合併廣播與 Global_var 群發訊息 (bc_ 指標)
- **訊息中心 (`backend/app.py` & `frontend/src/pages/MessageCenter.jsx`)**:
  - `get_user_history` (`/api/history/<user_id>`): 查詢擴展為同時檢索專屬對話、全體廣播 (`user_id = 'all'`) 與群發推播 (`user_id LIKE 'bc_%'`)。針對 `bc_` 指標記錄，自動查詢 `Global_var` 取得受眾清單並進行記憶體快取比對（`set`），當該使用者命中群發名單時動態合併呈現為官方帳號訊息，精準呈現在對話時間軸中。
  - `get_users_list` (`/api/users`): 在 SQL 中限定 `user_id LIKE 'U%' AND length(user_id) = 33`，徹底杜絕 `bc_` 群發識別碼或系統標記出現在聊天室列表。
  - 前端 `MessageCenter.jsx`: 在 `fetchUsers` 中增加過濾護欄，並在切換用戶時於背景補齊發送 `fetchHistory`，確保收到群發訊息的用戶對話室能即時呈現最新的推播訊息。

## [2026-09-02] 修復對話問卷起訖時間時區轉換問題 (UTC+8)
- **問卷管理 (`backend/endpoints/questionnaire.py`)**:
  - 修復 `_parse_time` 與 `_parse_time_bounds` 函式在轉換時間戳記時未指定時區的問題。
  - 明確綁定台灣時區 `UTC+8` (`timezone(timedelta(hours=8))`)，防止伺服器在 UTC 環境下將本地時間解析為 UTC 時間而產生 8 小時（28,800 秒）偏差，確保 LINE Bot 的 `sys.now()` 能在正確時間觸發問卷。

## [2026-09-01] 訊息中心 JSON 通用解析與問卷管理完成動作 Function 語法修復
- **問卷管理 (`backend/endpoints/questionnaire.py`)**:
  - 修復 `_build_finish_function` 在組裝 `tag_meta`、`journey_meta` 與 `rich_menu_meta` 之 `occurred_at` 時間戳記時產生的未封閉引號語法錯誤（`+ '}"` 修正為 `+ '"}'`），排除填寫完成時觸發之 `SyntaxError: unterminated string literal`。
- **訊息中心 (`frontend/src/pages/MessageCenter.jsx`)**:
  - 重構 `renderMessageContent`、`renderParsedItem`、`formatSidebarMessage` 與 `getSearchableText`：不再僅限定 `sys_reply` 類別才進行 JSON 解析，擴展至所有訊息分類（如 `Message`、`Response` 等）。
  - 當系統或旅程存入之 `content` 為包含 `type: "flex"` 或 `type: "text"` 的 JSON 格式（物件或陣列）時，前端自動解析並完整呈現為富文本文字與 Flex 預覽卡片，徹底消除直接顯示生硬 JSON 字串的問題。

## [2026-08-31] cron_table 排程任務全面函式化與排程群發單一任務升級
- **自動旅程 (`backend/app.py`)**:
  - `batch_enroll_journey_users_internal` (批次加入旅程) 與 `restart_project_user` (重啟旅程步驟) 寫入 `cron_table` 時，將原本的 `QA|<tag>` 標籤字串改寫為合法的 Python 函式呼叫 `get_out(qa('<tag>'))`。
  - 優化 `get_schedules` 與 `get_rule_sources` 訊息解析邏輯，同時相容 `get_out(qa('<tag>'))` 與 `QA|<tag>` 格式以提取 QA 內容並正確預覽。
- **排程群發訊息 (`backend/endpoints/broadcast.py`)**:
  - 重構 `execute_broadcast` 排程發送邏輯：不再對每位受眾個別插入 `cron_table`，改為插入單筆 `user_id = 'yzuadmin'` 的系統排程任務，`message_content` 填入 `sys.bmcast(m, qa('<tag>'), ...)`（結合 `dboperation.g_opr` 動態篩選名單）。
  - 將標籤與群組之 `g_opr` 篩選條件升級為帶單引號邊界的防呆版本（`[('name', 'tag', 'like'), ('value', "%'標籤名'%", 'like')]`），徹底防範 `VIP` 與 `SUPER_VIP` 等母子標籤被誤判命中的風險。
  - 同步更新 `delete_broadcast` 與 `get_broadcasts` (狀態對齊) 的查詢與刪除條件。
- **LIFF 問卷標籤寫入 (`backend/endpoints/liff_questionnaire.py`)**:
  - 統一標籤寫入格式為標準 Python List 字串 `str(merged)`（單引號格式），確保全系統標籤寫入引號格式一致。
- **資料庫遷移腳本 (`backend/scratch/migrate_cron_table_to_functions.py`)**:
  - 新增自動遷移腳本，可批次掃描所有 OA 資料庫並將 `cron_table` 中未執行的舊版 `QA|<tag>` 任務無損升級為函式格式。
- **前端 (`frontend/src/components/FlexMessageEditor.jsx`)**:
  - 重構 `sys_bind` payload 為獨立欄位架構：
    `sys_bind|tags|journey|menu|val|tag_key|journey_key|menu_key|meta_json`
    - `c_cut(5)`: 標籤 Meta Key（`tag_meta:<tag>`）
    - `c_cut(6)`: 旅程 Meta Key（`journey_meta:<id>`）
    - `c_cut(7)`: 圖文選單 Meta Key（`rich_menu_meta`）
    - `c_cut(8)`: 來源資訊 JSON（`{"source_type":"journey",...}`）
  - 避免重複 JSON 導致超過 LINE 300 字元上限，並解決 Python 列表推導式引發之 `NameError: pri_set is not defined`。
- **Q_bank 支援規範**:
  - 支援以標準單行語法執行：
    `pri_set(c_cut(5), c_cut(8)) if c_cut(5) else "", pri_set(c_cut(6), c_cut(8)) if c_cut(6) else "", pri_set(c_cut(7), c_cut(8)) if c_cut(7) else ""`。


## [2026-08-21] 圖文選單權限切換 switch_rm 雙向相容與 IndexError 防呆優化
- **Q_bank 工程用法則 (`switch_rm|*`)**:
  - 全面升級 `switch_rm|*` (Postback/Sensor) 法則語法，同時支援以原生 `richmenu-...` (LINE ID) 與系統自訂 `ui_uuid` 作為切換目標。
  - 將原本寫死之 `[0]` 下標索引用 Lambda 結構封裝 `(lambda res: ... if res else "")`，當查無圖文選單記錄時安全略過，徹底杜絕 `IndexError: list index out of range` 錯誤。
  - 加入 `eval(pri('tag') or '[]')` 空標籤字串安全防護。
  - 已同步將 `Q_bank:5013` 與 `Q_bank:yzulabuse` 的 `switch_rm|*` 規則更新完畢。

## [2026-08-21] 關鍵字回覆 Message 事件注入 Private_var 來源 Metadata (含 sys.now 動態時間)
- **前端 (`frontend/src/pages/RuleDesigner.jsx`)**:
  - 擴充 `stringifyFunction`，當使用者設定動作時，自動為 Message 規則產生對應動作之 `pri_set` 來源 metadata（包含 `tag_meta:<tag_name>`、`rich_menu_meta`、`journey_meta:<project_id>`）。
  - 在 `pri_set` 中利用 Line-Bot-Main 內建的 `sys.now('%Y-%m-%d %H:%M:%S')` 於用戶傳訊命中當下即時寫入精準的 `occurred_at` 發生時間。
  - 在 `handleSaveRow` 儲存時自動結合最新 `note` 與 `content` 重新組裝 `function`。
- **後端 (`backend/endpoints/rule_designer.py`, `backend/endpoints/customers.py`)**:
  - `rule_designer.py`: 新增 `strip_pri_set_meta` 解析輔助函數，在 `create_rule` 與 `update_rule` 建立/更新成對的 `Sensor` 規則時，自動過濾移除 `pri_set` 來源語法，確保 Sensor 規則僅保留執行動作。
  - `customers.py`: 為客戶列表與客戶詳情 API 增加 `occurred_at` 的 fallback 補齊機制，若舊有 metadata 未帶時間，自動自用戶互動歷程與最後訊息時間關聯補上。
- **客戶中心聯動 (`CustomerCenter.jsx`)**:
  - 用戶透過關鍵字觸發動作後，客戶中心標籤、圖文選單、自動旅程的 Tooltip 能正確讀取並顯示關鍵字規則名稱、觸發關鍵字與觸發時間。
- **後端 (`backend/endpoints/rule_designer.py`)**: 修正 `get_follow_rules` (預設法則建立/更新)、`create_follow_rule` (新增法則) 與 `update_follow_rule` (更新法則) 寫入 `Q_bank` 資料表時，將 `state_out` 欄位固定寫入 `'00000'`，並明確帶入 `history` 欄位寫入 `TRUE` (`True`)。

## [2026-07-31] 預設加入好友法則條件式圖文選單切換優化
- **後端 (`backend/endpoints/rule_designer.py`)**: 將 `DEFAULT_FOLLOW_FUNCTION` 中的圖文選單切換升級為條件式列表推導語法 `[update(f"switch_rm|{x['ui_uuid']}") for x in getTable(...)[:1]]`。當存在預設圖文選單時成功套用；若無預設選單則完全不執行 `update` 函數，徹底解開並杜絕 `IndexError: list index out of range` 錯誤。

## [2026-07-31] 加入好友設定 (Follow Rules) 專屬 Pages 與 Q_bank 整合
- **後端 (`backend/endpoints/rule_designer.py`)**: 
  - 新增 `/api/rule-designer/follow-rules` 專屬 API (GET, POST, PUT, TOGGLE)。
  - 實作「單一啟用限制檔護」：當已有被啟用的 Follow 法則時，嘗試啟用其他設定會被擋掉並提示錯誤訊息。
  - 強制於法則 `function` 欄位包含 `pri_set("name",sys.name(m)),pri_set("pic",sys.picture(m))`。
  - 強制於法則 `note` 欄位包含 `加入好友訊息` 標記。
  - 當全站無啟用的 Follow 法則時，自動初始化預設加入好友訊息法則與圖文選單套用語法。
- **前端 (`frontend/src/pages/WelcomeMessage.jsx`, `frontend/src/App.jsx`)**:
  - 新增獨立 Pages「加入好友設定」(`WelcomeMessage.jsx`)。
  - 承襲關鍵字回覆之 UI 操作邏輯，提供 1~5 則歡迎訊息編輯與標籤、圖文選單、自動旅程初始化動作設定。
  - 實作單一啟用限制檔護與提示 alert。
  - 在側邊欄與 Routes 註冊「加入好友設定」選單與路由。


## [2026-07-21] 問卷管理 note 欄位前綴格式變更
- **後端/前端 (`frontend/src/pages/RuleDesigner.jsx`, `frontend/src/pages/Questionnaire.jsx`, `backend/endpoints/questionnaire.py`)**: 變更問卷管理頁面寫入 DB 時 `note` 欄位的格式，將後綴 ` - 問卷管理` 更改為前綴 `問卷管理 - `。

## [2026-07-01] 圖文選單 Badge 顯示統一
- **前端 (`frontend/src/pages/RichMenu.jsx`)**: 根據 Issue #24，將圖文選單列表的狀態標記統一拆分為三個獨立 Badge 顯示：LINE 資源狀態、套用狀態、切換權限。

## [2026-06-04] - 遘ｻ髯､邉ｻ邨ｱ貂ｬ隧ｦ蜉溯�闊�ｸ�炊豁ｻ遒ｼ
### Removed
- `frontend/src/pages/TestRunner.jsx`: 遘ｻ髯､邉ｻ邨ｱ貂ｬ隧ｦ蜑咲ｫｯ鬆�擇縲ょ次蝗��夐城℃ Superpages 霍ｨ Heroku App 貂ｬ隧ｦ Line-Bot-Main 譫ｶ讒倶ｸ咲文�郡ocket.IO 蟒ｶ驕ｲ闊� DB Polling 蟆手�荳咲ｩｩ螳夲ｼ悟ｰ�隼轤ｺ蝨ｨ Line-Bot-Main 遶ｯ迯ｨ遶区ｸｬ隧ｦ縲�
- `backend/endpoints/test_runner.py`: 遘ｻ髯､邉ｻ邨ｱ貂ｬ隧ｦ蠕檎ｫｯ endpoint�亥桁蜷ｫ Socket.IO 逋ｼ騾∬� DB 霈ｪ隧｢驍剰ｼｯ�峨�
- `frontend/src/App.jsx`: 貂�勁 TestRunner 逧� import縲∬ｷｯ逕ｱ險ｭ螳壹（con 譏�蟆�》ooltip 闊�ｰ手ｦｽ蛻鈴｡ｯ遉ｺ蜷咲ｨｱ縲ＡPlay` icon 荳榊�菴ｿ逕ｨ�御ｸ菴ｵ蠕� lucide-react import 荳ｭ遘ｻ髯､縲�
- `backend/app.py`: 遘ｻ髯､ test_runner_bp Blueprint 險ｻ蜀翫�
- `scratch_replace.py`, `test_query.py`, `scratch_history.py`, `backend/scratch_history.py`: 貂�勁荳崎｢ｫ莉ｻ菴慕ｨ句ｼ丞ｼ慕畑逧�ｸ谺｡諤ｧ髯､骭ｯ閻ｳ譛ｬ縲�

## [2026-06-17] - 蜑咲ｫｯ蟐帝ｫ比ｸ雁さ螳ｹ驥城剞蛻ｶ闊�ｩ苓ｭ�
- **蜑咲ｫｯ (frontend/src/pages/Projects.jsx, Broadcast.jsx, RuleDesigner.jsx, RichMenu.jsx, LiffQuestionnaire.jsx, FlexMessageEditor.jsx)**:
  - 蟇ｦ菴懷燕遶ｯ荳雁さ讙疲｡域凾逧�ｮｹ驥城剞蛻ｶ闊�険隱､謠千､ｺ�碁∩蜈榊､ｧ讙疲｡井ｸ雁さ閾ｳ GitHub 騾�謌� Repo 閧･螟ｧ謌門屏 GitHub API 髯仙宛閠悟､ｱ謨励�
  - 蜷�｡槫梛蟐帝ｫ秘剞蛻ｶ�壼恂迚� (5 MB)縲∝ｽｱ迚� (50 MB)縲�浹讙� (30 MB)縲��占ｦｽ蝨� (1 MB)縲∝恂譁�∈蝟ｮ蝨也援 (1 MB)縲∝撫蜊ｷ閭梧勹蝨� (1 MB)縲�

## [2026-06-17] - 蝨匁枚驕ｸ蝟ｮ蜷梧ｭ･闊� Link 謖蛾�蛻�屬
- **蜑咲ｫｯ (frontend/src/pages/RichMenu.jsx)**:
  - 譁ｼ險ｭ險亥恂譁�∈蝟ｮ譎ゑｼ悟ｰ�次蜈育噪縲悟酔豁･閾ｳ LINE縲肴潔驤墓究蛻�ぜ縲悟酔豁･閾ｳ LINE縲崎�縲悟酔豁･荳ｦ Link縲榊�蛟矩∈鬆�ｼ御ｻ･謗ｧ蛻ｶ逋ｼ菴域凾譏ｯ蜷ｦ隕∫ｫ句叉隗ｸ逋ｼ闊�ｨ咏ｱ､謌門�鬮皮畑謌ｶ逧�ｶ∝ｮ壹�

## [2026-06-17] - 蝨匁枚驕ｸ蝟ｮ讓咏ｱ､闊��蜍慕ｶ∝ｮ壽峩譁ｰ
- **蠕檎ｫｯ (backend/endpoints/richmenu.py, backend/endpoints/customers.py)**:
  - 蟇ｦ菴懷渕譁ｼ讓咏ｱ､逧��蜍募喧蝨匁枚驕ｸ蝟ｮ邯∝ｮ壽ｩ溷宛 (`bulk_check_and_update_rich_menu`)縲�
  - 譁ｰ蠅� `/api/customers/count-by-tags` 逕ｨ譁ｼ險育ｮ礼ｬｦ蜷域ｨ咏ｱ､逧�畑謌ｶ莠ｺ謨ｸ縲�
  - 蠕樔ｽｿ逕ｨ閠�ｨｭ螳夊ｮ頑峩 (譁ｰ蠅�/蛻ｪ髯､讓咏ｱ､) 謌也匸菴亥恂譁�∈蝟ｮ譎ゑｼ瑚�蜍墓名閭梧勹隗ｸ逋ｼ菴ｿ逕ｨ閠�噪蝨匁枚驕ｸ蝟ｮ蛻�鋤縲�
- **蜑咲ｫｯ (frontend/src/pages/RichMenu.jsx)**:
  - 遘ｻ髯､闊顔沿縲梧ｬ企剞謗ｧ邂｡縲肴焔蜍戊ｨｭ螳壻ｻ矩擇縲�
  - 邱ｨ霈ｯ蝨匁枚驕ｸ蝟ｮ譁ｰ蠅槭悟�髢九崎�縲碁剞螳� (謖�ｮ壽ｨ咏ｱ､)縲埼幕謾ｾ迢諷九�
  - 謾ｯ謠ｴ蜍墓�隍�∈讓咏ｱ､�御ｸｦ蜊ｳ譎る�占ｦｽ鬆占ｨ亥･礼畑莠ｺ謨ｸ縲�
  - 蛻苓｡ｨ莉矩擇譖ｴ譁ｰ讓咏ｱ､闊�匸菴育朽諷矩｡ｯ遉ｺ縲�

## 2026-06-16

### 譁ｰ蠅櫁�蜆ｪ蛹�
- **讙疲｡井ｸ雁さ髦ｲ蜻��謠千､ｺ (Request)**�夂ぜ邉ｻ邨ｱ荳ｭ謇譛我ｸ雁さ蝨也援縲∝ｽｱ迚��髻ｳ險顔噪蜉溯� (`Broadcast.jsx`, `Projects.jsx`, `RuleDesigner.jsx`) 邨ｱ荳蜉�蜈･縲御ｸ雁さ荳ｭ...縲咲噪霈牙�蜍慕吻謠千､ｺ (CircularProgress)�御ｸｦ蝨ｨ髱槫酔豁･荳雁さ譛滄俣閾ｪ蜍慕ｦ∫畑 (Disable) File Input 謖蛾��碁亟豁｢蝗�邯ｲ霍ｯ蟒ｶ驕ｲ蟆手�菴ｿ逕ｨ閠�ｪ､莉･轤ｺ邉ｻ邨ｱ蜊｡豁ｻ閠碁㍾隍�ｻ樊投縲�
- **螳｢謌ｶ荳ｭ蠢�峩謗･鬘ｯ遉ｺ譌�ｨ玖�蝨匁枚驕ｸ蝟ｮ (Request)**��
  - **蠕檎ｫｯ譫ｶ讒区峩譁ｰ (雉�侭蠎ｫ蠢ｫ蜿�)**�壼惠 `backend/endpoints/richmenu.py` 荳ｭ�悟ｰ� `bulk_link_all_users`縲～bulk_unlink_all_users`縲～set_default_rich_menu` 遲� API 謫堺ｽ懷酔豁･蟇ｫ蜈･閾ｳ譛ｬ蝨ｰ雉�侭蠎ｫ逧� `Private_var` (蛟句挨驕ｸ蝟ｮ) 闊� `Global_var` (鬆占ｨｭ驕ｸ蝟ｮ)�悟ｯｦ迴ｾ縲瑚ｳ�侭蠎ｫ蠢ｫ蜿匁ｩ溷宛縲搾ｼ碁∩蜈埼�ｻ郢∝髄 LINE 譟･隧｢蟆手�謨郁�逑ｶ鬆ｸ闊�｢ｫ Rate Limit縲�
  - **蠕檎ｫｯ譟･隧｢蜆ｪ蛹�**�夐㍾讒� `backend/endpoints/customers.py` 逧� `/customers` 蛻苓｡ｨ譟･隧｢�檎峩謗･蛻ｩ逕ｨ `LEFT JOIN` 譛ｬ蝨ｰ `user_project_status` 蜿門ｾ鈴ｲ陦御ｸｭ逧��蜍墓羅遞具ｼ御ｸｦ邨仙粋 `rich_menu` 蠢ｫ蜿厄ｼ檎┌蟒ｶ驕ｲ蝗槫さ蛹�性譌�ｨ玖�驕ｸ蝟ｮ雉�ｨ顔噪邨先棡縲�
  - **蜑咲ｫｯ蛻苓｡ｨ謫ｴ蜈�**�壼惠 `frontend/src/pages/CustomerCenter.jsx` 螳｢謌ｶ蛻苓｡ｨ荳ｭ譁ｰ蠅槭瑚�蜍墓羅遞九崎�縲悟恂譁�∈蝟ｮ縲肴ｬ�ｽ搾ｼ檎ｮ｡逅�藤迴ｾ蝨ｨ荳埼怙鮟樣幕蛛ｴ驍頑ｬ�叉蜿ｯ荳隕ｽ謇譛臥畑謌ｶ逶ｮ蜑咲噪譌�ｨ矩ｲ蠎ｦ闊�･礼畑逧�∈蝟ｮ迢諷九�
- **邯懷粋謨ｸ謫壽凾髢鍋ｯ�恪髯仙宛 (Request)**�壻ｿｮ謾ｹ `frontend/src/pages/Statistics.jsx`�檎ぜ邯懷粋謨ｸ謫壼�譫千噪譌･譛滄∈謫�勣蜉�荳� `min` 闊� `max` 螻ｬ諤ｧ�碁剞蛻ｶ縲碁幕蟋区凾髢謎ｸ榊庄譎壽名邨先據譎る俣縲阪√檎ｵ先據譎る俣荳榊庄譌ｩ譁ｼ髢句ｧ区凾髢薙搾ｼ御ｸ皮ｵ先據譎る俣譛螟ｧ蛟ｼ髯仙宛轤ｺ莉雁､ｩ縲�

## [2026-06-12] UI闊�ｩｩ螳壽ｧ菫ｮ蠕ｩ (莉矩擇縲∝�陦ｨ謗貞ｺ上´INE螳俶婿蟶ｳ陌溷錐遞ｱ鬘ｯ遉ｺ)
- **蟾ｦ蛛ｴ驍頑ｬ�｡ｯ遉ｺ LINE 螳俶婿蟶ｳ陌溷錐遞ｱ (Request 1)**�壼惠 `backend/app.py` 逧� `/api/my_oas` 遶ｯ鮟樔ｸｭ蜉�蜈･蜻ｼ蜿ｫ LINE Messaging API (`/v2/bot/info`)�悟虚諷句叙蠕嶺ｸｦ鬘ｯ遉ｺ逵溷ｯｦ逧�ｮ俶婿蟶ｳ陌滄｡ｯ遉ｺ蜷咲ｨｱ (displayName)�梧崛謠帶脂蜴滓悽蜒�｡ｯ遉ｺ雉�侭蠎ｫ蜈ｧ驛ｨ險ｭ螳夂噪蜷咲ｨｱ縲�
- **閾ｪ蜍墓羅遞区賜遞句�陦ｨ UI 蜆ｪ蛹� (Request 2)**�壻ｿｮ謾ｹ `frontend/src/pages/Projects.jsx`�檎ぜ謗堤ｨ句�陦ｨ縲∝ｰ域｡亥�陦ｨ闊�畑謌ｶ蛻苓｡ｨ蜉�蜈･蝗ｺ螳夂噪譛螟ｧ鬮伜ｺｦ (`max-height: calc(100vh - 280px)`) 闊�桙逶ｴ謐ｲ霆ｸ (`overflow-y: auto`)�瑚ｧ｣豎ｺ謗堤ｨ区丙驥城℃螟壽凾鬆�擇辟｡髯仙ｻｶ莨ｸ逧�撫鬘鯉ｼ御ｽｿ蜈ｶ謗堤沿陦檎ぜ闊�ｮ｢謌ｶ荳ｭ蠢�ｸ閾ｴ縲�
- **險頑�荳ｭ蠢�♀螟ｩ螳､鬆�ｺ剰ｷｳ蜍穂ｿｮ蠕ｩ (Request 3)**�壻ｿｮ蠕ｩ `frontend/src/pages/MessageCenter.jsx` 荳ｭ�梧ｯ� 5 遘定ｼｪ隧｢譖ｴ譁ｰ逕ｨ謌ｶ蛻苓｡ｨ譎ゑｼ悟屏螟壼狗畑謌ｶ蜈ｷ譛臥嶌蜷檎噪 `last_time` (譛蠕瑚ｨ頑�譎る俣) 蟆手� React 謗貞ｺ丈ｸ咲ｩｩ螳� (Unstable Sort) 閠檎匸逕溷�陦ｨ髫ｨ讖溯ｷｳ蜍慕噪蝠城｡後ら樟蟾ｲ蜉�蜈･ `user_id` 菴懃ぜ谺｡隕∵賜蠎丈ｾ晄答 (Tie-breaker)�檎｢ｺ菫晏惠譎る俣逶ｸ蜷梧凾鬆�ｺ丞崋螳壻ｸ崎ｷｳ蜍輔�
- **髣憺嵯蟄怜屓隕�ｦ冶ｦｺ蛹也ｷｨ霈ｯ蝎ｨ邵ｮ蟆� (Request 4)**�壻ｿｮ謾ｹ `frontend/src/pages/RuleDesigner.jsx` 荳ｭ逧� `FlexMessageEditor` 螟門ｱ､ Modal 讓｣蠑上ょｰ��蟇ｬ蠎ｦ蠕樔ｽ疲ｻｿ蜈ｨ陞｢蟷戊ｪｿ謨ｴ轤ｺ 55% 邯ｲ鬆∝ｯｬ蠎ｦ (闊�ｾ､逋ｼ險頑�邱ｨ霈ｯ蝎ｨ螟ｧ蟆冗嶌莉ｿ)�御ｸｦ蟆�ｽ咲ｽｮ鄂ｮ荳ｭ�梧隼蝟�惠螟ｧ陞｢蟷穂ｸ顔ｷｨ霈ｯ譎りｦ冶ｦｺ驕取名逋ｼ謨｣逧�撫鬘後�
## [2026-05-25] 邉ｻ邨ｱ遨ｩ螳壽ｧ菫ｮ蠕ｩ (險頑�蟒｣謦ｭ縲∝恂譁�∈蝟ｮ縲∵賜遞区凾蜊)
- **險頑�荳ｭ蠢�ｻ｣謦ｭ菫ｮ蠕ｩ (Issue 1)**�壻ｿｮ蠕ｩ `app.py` 荳ｭ蝗�驕ｺ貍丞険蜈･ `send_socket_event` 蟆手�逧�匸騾∬ｨ頑�縲∵眠蠅櫁�蛻ｪ髯､讓咏ｱ､譎ら匸逕溽噪 500 Socket.IO Trigger Error縲�
- **蝨匁枚驕ｸ蝟ｮ菫ｮ蠕ｩ (Issue 2)**��
  - **闕臥ｨｿ蝨也援驕ｺ螟ｱ**�壻ｿｮ蠕ｩ蝨ｨ `RichMenu.jsx` 荳ｭ蜆ｲ蟄倩拷遞ｿ譎る⊆螟ｱ蜴溷ｧ句恂迚�噪骭ｯ隱､縲ら樟蝨ｨ蝨也援譛��蜍戊ｽ画鋤轤ｺ Base64 譬ｼ蠑丈ｸｦ闊�拷遞ｿ雉�侭荳蜷悟┫蟄假ｼ碁㍾譁ｰ邱ｨ霈ｯ譎り�豁｣遒ｺ驍�次蜃ｺ `File` 迚ｩ莉ｶ縲�
  - **蛻�鋤驕ｸ蝟ｮ 400 骭ｯ隱､**�壻ｿｮ蠕ｩ蜑咲ｫｯ蝨ｨ險ｭ螳壹悟�謠幃∈蝟ｮ縲�(richmenuswitch) 蜍穂ｽ懈凾�悟屏譛ｪ謾懷ｸｶ LINE API 謇髴荵� `richMenuAliasId` 谺�ｽ崎檎匸蟶�､ｱ謨礼噪蝠城｡鯉ｼ御ｸｦ蟆� action.data 霓画鋤轤ｺ蜷域ｳ慕噪 switch 蜑咲ｶｴ譬ｼ蠑上�
- **閾ｪ蜍墓賜遞区凾蜊霓画鋤菫ｮ蠕ｩ (Issue 3)**��
  - 菫ｮ蠕ｩ `endpoints/broadcast.py` 荳ｭ蟇ｫ蜈･ `cron_table` 逧� `push_time` 譎ょ項骭ｯ隱､縲ょ�蜑咲峩謗･蟆�燕遶ｯ蛯ｳ蜈･逧�床轣｣譎る俣 (UTC+8) 菴懃ぜ Naive Time 蟄伜��悟ｰ手�雉�侭蠎ｫ蛻､螳壽凾髢楢誠蠕� 8 蟆乗凾閠檎┌豕墓潔譎りｧｸ逋ｼ謗堤ｨ九ら樟蟾ｲ謾ｹ轤ｺ蠑ｷ蛻ｶ蟆�磁謾ｶ逧�凾髢楢ｽ臥ぜ UTC 蠕悟�蟄伜�雉�侭蠎ｫ縲�
### [2026-05-21] 菫ｮ豁｣ LIFF ID 骭ｯ隱､蟆手�逧��蟋句喧螟ｱ謨苓�謇区ｩ溽ｧ帝蝠城｡�
- **菫ｮ豁｣ LIFF 蝠丞差 ID**�壼ｰ� `superpages` 蜑咲ｫｯ逧� `LiffQuestionnaire.jsx` 莉･蜿顔昏遶矩Κ鄂ｲ逧� `liff_questionnaire/index.html` 荳ｭ隱､讀咲噪闊� LIFF ID `2009851813-AgTeSa4r` 譖ｴ謠帷ぜ豁｣遒ｺ逧�ｰ亥ｱｬ LIFF ID `2009851813-eNpc9OUb`縲る呵ｧ｣豎ｺ莠�屏 LIFF ID 荳咲ｬｦ蜷亥ｰ手� Endpoint URL 鬩苓ｭ牙､ｱ謨暦ｼ碁ｲ閠碁�謌先焔讖溽沿 LINE 遘帝闊�崕閻ｦ迚亥今蝨ｨ霈牙�逡ｫ髱｢逧�撫鬘後ゑｼ亥恂譁�∈蝟ｮ闊� Flex 邱ｨ霈ｯ蝎ｨ逕ｨ譁ｼ霍ｳ霓芽ｿｽ雹､逧�粥閭ｽ蜑�ｿ晉蕗菴ｿ逕ｨ蜴� LIFF ID�峨�
- **蠑ｷ蛹也ｶｲ蝮蜿�丙隗｣譫先ｩ溷宛**�壼惠 `liff_questionnaire/index.html` 荳ｭ蜉�蜈･蟆� `liff.state` 讖溷宛逧�髪謠ｴ縲ら文 LINE 螳｢謌ｶ遶ｯ驥榊ｰ主髄譎ょｰ�衍隧｢蜿�丙髫ｱ阯乗名 `liff.state` 蜈ｧ譎ゑｼ瑚�豁｣遒ｺ隗｣譫蝉ｸｦ蜷井ｽｵ蜃ｺ `oaId` 闊� `surveyId`�悟ｾｹ蠎戊ｧ｣豎ｺ騾ｲ蜈･蝠丞差蜊ｻ鬘ｯ遉ｺ縲檎ｶｲ蝮郛ｺ蟆大ｿ�ｦ∝純謨ｸ縲咲噪蝠城｡後�
- **菫ｮ蠕ｩ蠕檎ｫｯ CORS 霍ｨ蝓滄仆謫句撫鬘�**�壻ｿｮ豁｣ `backend/app.py` 荳ｭ `flask_cors` 髣懈名 GitHub Pages 邯ｲ蝓溽噪逋ｽ蜷榊粍險ｭ螳夲ｼ悟ｰ�┌謨育噪蟄嶺ｸｲ豈泌ｰ� `"https://*.github.io"` 譖ｿ謠帷ぜ豁｣隕剰｡ｨ遉ｺ蠑� `re.compile(r"^https://.*\.github\.io$")`縲る呵ｧ｣豎ｺ莠�ｾ檎ｫｯ譏取�蝗槫さ 200 OK�悟燕遶ｯ蜊ｻ蝗� CORS 霍ｨ蝓滄仆謫玖悟ｼ慕匸縲檎┌豕募叙蠕怜撫蜊ｷ雉�侭縲咲噪 Network Error 蝠城｡後�
- **菫ｮ蠕ｩ蜑咲ｫｯ霈ｸ蜈･譯�悴貂ｲ譟鍋噪蝠城｡�**�壻ｿｮ豁｣ `liff_questionnaire/index.html` 荳ｭ蛻､譁ｷ鬘檎岼蝙区� (answer_type) 逧�錐遞ｱ蟆肴㊨骭ｯ隱､縲ょｰ� `select` 譖ｴ豁｣轤ｺ `single_choice`縲∝ｰ� `multi` 譖ｴ豁｣轤ｺ `multiple_choice`�御ｸｦ陬應ｸ顔ｼｺ蟆醍噪 `number` 鬘槫梛霈ｸ蜈･譯�ｼ檎｢ｺ菫晄園譛蛾｡悟梛逧��豁｣蟶ｸ鬘ｯ遉ｺ闊�ｽ懃ｭ斐�

### [2026-05-21] LIFF 蝠丞差UI騾夂衍謠宣�縲∫ｧｻ蝨ｰ髢狗匸闊�焔讖溷叉譎る梨髢牙撫鬘梧賜菫ｮ
- **蜑咲ｫｯ蝠丞差邂｡逅�ｼ�iffQuestionnaire.jsx��**�壼刈蜈･霈牙�蝠丞差隧ｳ諠��蜆ｲ蟄倅ｿｮ謾ｹ譎ら噪 Toast 迢諷矩夂衍謠宣��悟━蛹紋ｽｿ逕ｨ閠�桃菴憺ｫ秘ｩ暦ｼ帛酔譎ょ惠蜆ｲ蟄倅ｿｮ謾ｹ謌門ｻｺ遶句撫蜊ｷ譛滄俣�碁剞蛻ｶ縲悟叙豸育ｷｨ霈ｯ縲肴潔驤慕ぜ disabled�碁亟遽�ｫｶ諷玖｡晉ｪ∬�髱樣�先悄驥崎ｨｭ縲�
- **閾ｪ蜍募ｸｶ蜈･ API Origin 蜿�丙**�壽名蜑咲ｫｯ逕滓�隍�｣ｽ騾｣邨先凾�瑚�蜍戊ｧ｣譫千文蜑� Axios `api.defaults.baseURL` 謌也剰ｦｽ蝎ｨ location 騾｣邱� Origin�瑚�蜍暮刋蜉� `backend` 蜿�丙閾ｳ LIFF URL�瑚ｮ� LINE 螳｢謌ｶ遶ｯ閭ｽ蜍墓�遏･驕楢ｦ�｣邱夂噪蠕檎ｫｯ API 菴咲ｽｮ縲�
- **LIFF 蝪ｫ蟇ｫ鬆∝━蛹厄ｼ�iff_questionnaire/index.html��**��
  - 蟆� `liff.init()` 蛻晏ｧ句喧豁･鬩溷━蜈域署蛻ｰ譛蜑咲ｫｯ�碁亟遽� LINE App 蜈ｧ鄂ｮ轢剰ｦｽ蝎ｨ蝗�驕取掠蝓ｷ陦瑚玲凾逧�ｾ檎ｫｯ API 隲区ｱり碁ｾ譎り�蜍暮梨髢会ｼ育ｧ帝蝠城｡鯉ｼ峨�
  - 驥肴ｧ句�蟋句喧闊�険隱､謐墓拷讖溷宛�瑚凶譁ｼ LINE 蜈ｧ霈牙�謌門�蟋句喧螟ｱ謨暦ｼ悟髄荳頑給蜃ｺ骭ｯ隱､荳ｦ鬘ｯ遉ｺ髦ｲ遖ｦ諤ｧ逧�ｴ�初骭ｯ隱､謠千､ｺ逡ｫ髱｢�悟ｼ募ｰ惹ｽｿ逕ｨ閠�賜譟･�梧署蜊� App 蛛･蜈ｨ蠎ｦ縲�
  - 鬆占ｨｭ蠕檎ｫｯ菴榊捩 `DEFAULT_BACKEND_ORIGIN` 隱ｿ謨ｴ轤ｺ豁｣蠑冗腸蠅� `https://irl-svr.ee.yzu.edu.tw:5017`縲�
- **貂�炊闊頑ｪ疲｡郁�遘ｻ蝨ｰ髢狗匸**��
  - 迚ｩ逅�穐髯､蜴溷�菴肴名 `superpages/liff-questionnaire/` 逧��蜑咲ｫｯ蝪ｫ蟇ｫ遶ｯ莉｣遒ｼ�悟ｮ悟�驕ｷ遘ｻ閾ｳ迯ｨ遶狗噪蜆ｲ蟄伜ｺｫ逶ｮ骭� `c:\Users\70640\Documents\GitHub\liff_questionnaire\` 荳具ｼ碁∩蜈埼㍾隍��迚域悽豺ｷ莠ゅ�

### [2026-05-21] LIFF 蝠丞差蜉溯�谺�ｽ崎ｪｿ謨ｴ闊�凾髢� Bug 菫ｮ蠕ｩ
- **菫ｮ豁｣髢句ｧ玖�邨先據譎る俣 Bug**�壻ｿｮ蠕ｩ `_parse_time` 隗｣譫� datetime-local 譎る聞蠎ｦ險育ｮ鈴険隱､�亥屏 `len(fmt)` 蝗槫さ譬ｼ蠑丈ｻ｣遒ｼ蟄怜�謨ｸ閠碁撼譬ｼ蠑丞喧蟄嶺ｸｲ逧�ｭ怜�謨ｸ�牙ｰ手�譎る俣隗｣譫千ぜ None 逧� Bug縲よ隼逕ｨ蜍墓�髟ｷ蠎ｦ謫ｷ蜿冶ｧ｣譫舌�
- **遘ｻ髯､ `liff_id` 谺�ｽ�**�壼ｻ｢髯､荳ｦ遘ｻ髯､ `liff_questionnaires` 荳ｭ辟｡蟇ｦ雉ｪ菴懃畑逧� `liff_id` 谺�ｽ阪よ峩譁ｰ蠕檎ｫｯ DDL縲∝ｻｺ遶玖�蜍募濤陦� `DROP COLUMN` 驕ｷ遘ｻ縲∫ｧｻ髯､ `create_survey` 闊� `_survey_payload` 荳ｭ隧ｲ谺�ｽ榊ｭ伜叙�御ｸｦ譖ｴ譁ｰ蝪ｫ遲秘��擇 [index.html](file:///c:/Users/70640/Documents/GitHub/superpages/liff-questionnaire/index.html) 逶ｴ謗･菴ｿ逕ｨ鬆占ｨｭ ID縲�
- **蟒ｺ遶句ｹｳ髱｢蛹紋ｽ懃ｭ� VIEW**�壼惠雉�侭蠎ｫ蟒ｺ遶区ｪ｢隕冶｡ｨ `v_liff_questionnaire_results:{app_id}`�梧紛蜷亥撫蜊ｷ縲∝撫鬘後∽ｽ懃ｭ比ｸｻ讙碑�譏守ｴｰ�梧婿萓ｿ邂｡逅�藤莉･蝟ｮ荳蟷ｳ髱｢陦ｨ譟･髢ｱ縲瑚ｪｰ蝨ｨ菴墓凾蝪ｫ莠�ｻ鮗ｼ遲疲｡医搾ｼ御ｸ咲�ｴ螢樊里譛臥噪荳蟆榊､壽ｭ｣隕丞喧邨先ｧ九�

### [2026-05-21] LIFF 蝠丞差邂｡逅�粥閭ｽ蜆ｪ蛹冶�邱ｨ霈ｯ蜉溯�蟇ｦ菴�
- **LIFF蝠丞差邱ｨ霈ｯ蜉溯� (Edit Questionnaire)**��
  - **蠕檎ｫｯ**�壼ｯｦ菴� `PUT /api/liff-questionnaires/<survey_key>` API縲る亟遖ｦ諤ｧ豈泌ｰ榊燕遶ｯ蛯ｳ蜈･逧�撫鬘檎ｵ先ｧ具ｼ御ｽｿ逕ｨ `UPDATE` / `INSERT` / `DELETE` 豺ｷ蜷亥酔豁･讖溷宛�檎｢ｺ菫晄里譛蛾琉鬚倡噪雉�侭蠎ｫ驕槫｢� `id` 荳崎ｮ奇ｼ御ｿ晁ｭｷ豁ｷ蜿ｲ菴懃ｭ皮ｴ骭�噪螳梧紛諤ｧ闊�庄隶諤ｧ縲�
  - **蜑咲ｫｯ**�壼惠蝠丞差蛻苓｡ｨ蜊｡迚�ｸ頑眠蠅槭檎ｷｨ霈ｯ蝠丞差縲肴潔驤包ｼ幃ｻ樊投譎る城℃ API 霈牙�蝠丞差鬘檎岼隧ｳ諠�ｸｦ蝪ｫ蜈･蟾ｦ蛛ｴ陦ｨ蝟ｮ�碁ｻ樊投縲悟┫蟄倅ｿｮ謾ｹ縲榊他蜿ｫ蠕檎ｫｯ API 蜆ｲ蟄假ｼ御ｸｦ謾ｯ謠ｴ縲悟叙豸育ｷｨ霈ｯ縲埼㍾險ｭ陦ｨ蝟ｮ縲よｭ､螟厄ｼ悟惠蛻�鋤 OA 譎ゑｼ瑚�蜍墓ｸ�ｩｺ荳ｦ驥崎ｨｭ邱ｨ霈ｯ迢諷九�
  - **謖蛾�髦ｲ隴ｷ**�夂文鮟樊投縲悟┫蟄倅ｿｮ謾ｹ縲肴�縲悟ｻｺ遶九堺ｸ碑剳譁ｼ蜆ｲ蟄倅ｸｭ��saving` 迢諷具ｼ画凾�碁剞蛻ｶ縲悟叙豸育ｷｨ霈ｯ縲肴潔驤戊ｮ顔ぜ蛛懃畑��isabled�会ｼ碁亟豁｢遶ｶ諷玖｡晉ｪ√�
- **TagInput 驕ｸ鬆��隶諤ｧ蜆ｪ蛹� (Tag Select UI)**��
  - 菫ｮ蠕ｩ `TagInput.jsx` 荳ｭ蜿ｯ逕ｨ讓咏ｱ､荳区級驕ｸ蝟ｮ譁�ｭ鈴｡剰牡譛ｪ譏守｢ｺ謖�ｮ夲ｼ悟惠譟蝉ｺ帷腸蠅�ｸ句争鮟題牡閠瑚�轣ｰ濶ｲ閭梧勹��#333`�芽｡晉ｪ√∝ｰ手�逵倶ｸ肴ｸ�噪蝠城｡鯉ｼ梧�遒ｺ謖�ｮ夂ぜ逋ｽ濶ｲ (`#fff`)縲�
- **髫ｱ阯� appName 闊� surveyId (Remove helper texts & keys)**��
  - 遘ｻ髯､蟒ｺ遶� LIFF 蝠丞差陦ｨ蝟ｮ譎る｡ｯ遉ｺ逧� `appName: XXX` 霈泌勧隱ｪ譏取枚蟄暦ｼ御ｸｦ遘ｻ髯､蝠丞差蜊｡迚�ｸ顔噪 `surveyId: XXX` 邉ｻ邨ｱ隴伜挨譁�ｭ暦ｼ梧署蜊�ｻ矩擇謨ｴ貎泌ｺｦ闊�ｮ牙�諤ｧ縲�
- **謠蝉ｾ� GitHub Pages 蝟ｮ鬆∝燕遶ｯ蝪ｫ蟇ｫ遶ｯ (GitHub Pages Frontend)**��
  - 譁ｰ蠅� `liff-questionnaire/index.html` 髱懈�蝪ｫ蟇ｫ邯ｲ鬆√よ髪謠ｴ LINE LIFF 蛻晏ｧ句喧縲∬ｺｫ蛻�ｩ苓ｭ峨∝虚諷矩｡檎岼霈牙�闊�燕遶ｯ霈ｸ蜈･譬｡豁｣�御ｸｦ謠蝉ｾ帷腸蠅� API 菴榊捩險ｭ螳夐ｽ定ｼｪ�梧婿萓ｿ逶ｴ謗･逋ｼ蟶�名 GitHub Pages 險礼ｮ｡縲�
- **菫ｮ蠕ｩ隍�｣ｽ騾｣邨仙､ｱ謨怜ｰ手�蟒ｺ遶句､ｱ謨� (Clipboard Copy Fix)**��
  - 蟆�､�｣ｽ騾｣邨先ｩ溷宛莉･ try-catch 蛹�｣ｹ�御ｸｦ蜉�蜈･蛯ｳ邨ｱ input textarea fallback `document.execCommand` 髮咎亟陦帶ｩ溷宛�碁亟豁｢ clipboard writeText 蝗�辟｡辟ｦ鮟樊�髱� HTTPS 谺企剞諡堤ｵ戊悟ｰ手�謨ｴ蛟句撫蜊ｷ蟒ｺ遶� Promise 荳ｭ譁ｷ闊�｡ｯ遉ｺ骭ｯ隱､縲�

## [2026-05-21] 螟壼ｰ域｡郁� OA 蛻�鋤迢諷区ｮ倡蕗 Bug 菫ｮ蠕ｩ
- **(驥崎ｦ�) 菫ｮ蠕ｩ霍ｨ蟆域｡磯�占ｼ牙ｿｫ蜿匁ｱ｡譟� Bug**�壻ｿｮ蠕ｩ `api.js` 荳ｭ Axios request 謾疲穐蝎ｨ譛�┌譴昜ｻｶ莉･逡ｶ蜑咲ｶｲ蝮霍ｯ蠕題ｦ�搭謇句虚蟶ｶ蜈･荵� `X-OA-ID` 讓咎�ｭ逧�撫鬘後る吝ｰ手�閭梧勹鬆占ｼ牙�莉門ｰ域｡育噪雉�侭譎ら匸騾∽ｺ�険隱､逧� `X-OA-ID` 讓咎�ｭ�碁ｲ閠梧ｱ｡譟謎ｺ�ｿｫ蜿冶ｳ�侭騾�謌仙ｰ域｡磯俣雉�侭謳樊ｷｷ縲ら樟蟾ｲ謾ｹ轤ｺ蜒�惠譛ｪ謇句虚險ｭ螳壽凾謇榊ｾ樒ｶｲ蝓溷源驟肴ｳｨ蜈･縲�
- **螳｢謌ｶ荳ｭ蠢�朽諷矩㍾險ｭ**�壻ｿｮ蠕ｩ `CustomerCenter.jsx` 蝨ｨ蛻�鋤 OA (`oaId` 隶頑峩) 譎ゑｼ梧悴閭ｽ蜊ｳ譎よ峩譁ｰ謌匁ｸ�ｩｺ闊雁ｮ｢謌ｶ雉�侭闊��鬆∫朽諷具ｼ檎樟蟾ｲ蜉�蜈･萓晁ｳｴ鬆�屮閨ｽ荳ｦ貂�ｩｺ state 逧�ｮ牙�驥崎ｼ蛾ｏ霈ｯ縲�
- **蝠丞差邂｡逅�朽諷矩㍾險ｭ**�壻ｿｮ蠕ｩ `Questionnaire.jsx` 蛻�鋤 OA 譎よｮ倡蕗荳贋ｸ蛟句ｰ域｡亥撫蜊ｷ逧� Bug�檎樟蟾ｲ譁ｼ逶｣閨ｽ `oaId` 逧� effect 荳ｭ蜈域ｸ�ｩｺ蝠丞差鄒､邨�∝�陦ｨ�御ｸｦ驥崎ｨｭ陦ｨ蝟ｮ迢諷九�
- **險頑�荳ｭ蠢�庄逕ｨ讓咏ｱ､蛻�鋤**�壻ｿｮ蠕ｩ `MessageCenter.jsx` 蠕樔ｸ榊酔 OA 蛻�鋤譎ゑｼ梧ｨ咏ｱ､遽ｩ驕ｸ貂�粍莉肴ｮ倡蕗荳雁� OA 逧�ｨ咏ｱ､逧� Bug縲ら樟蟾ｲ蝨ｨ `location.pathname` 隶頑峩逧� effect 荳ｭ蜈域ｸ�ｩｺ蜿ｯ逕ｨ讓咏ｱ､荳ｦ驥肴眠 fetch縲�

## [2026-05-21] 雉�侭蠎ｫ騾｣邱壼､匁ｴｩ螳牙�菫ｮ蠕ｩ
- **蠕檎ｫｯ騾｣邱壼､匁ｴｩ蜈ｨ髱｢菫ｮ蠕ｩ**�夂ｳｻ邨ｱ諤ｧ菫ｮ蠕ｩ `app.py` 荳ｭ邏� 20 蛟� Route Handler 逧�些髫ｪ騾｣邱壽ｨ｡蠑擾ｼ檎ｵｱ荳謾ｹ轤ｺ `conn = None` 蛻晏ｧ句喧 + `try/except/finally`�檎｢ｺ菫� Exception 逋ｼ逕滓凾騾｣邱� 100% 豁ｸ驍�� `ThreadedConnectionPool`縲�
- **菫ｮ蠕ｩ髮咎㍾騾｣邱� Bug**�壻ｿｮ蠕ｩ `delete_project`縲～delete_schedule` 驥崎､�他蜿ｫ `get_db_connection()` 蟆手�隨ｬ荳譴晞｣邱壽ｰｸ荵�ｴｩ貍擾ｼ梧隼轤ｺ隍�畑蜷御ｸ譴晞｣邱壹�
- **菫ｮ蠕ｩ `import_project_schedules` 騾｣邱夊ｦ�搭 Bug**�壼�謨ｸ荳ｭ谿ｵ蜀肴ｬ｡雉ｦ蛟ｼ `conn = get_db_connection()` 譛�ｴｩ貍丞燕荳譴晞｣邱夲ｼ梧隼轤ｺ謨ｴ蛟句�謨ｸ蜈ｱ逕ｨ蜷御ｸ譴晞｣邱壻ｸｦ邨ｱ荳蝨ｨ `finally` 豁ｸ驍��
- **菫ｮ蠕ｩ `customers.py` 蛻晏ｧ句喧鬆�ｺ�**�壼､壼句�謨ｸ蝨ｨ `try` 螟夜Κ蜿夜｣邱夲ｼ形cur` 譛ｪ螳夂ｾｩ譎� `finally` 螟ｱ謨苓ｷｳ驕� `conn.close()`�悟�驛ｨ謾ｹ逕ｨ `if cur:` / `if conn:` 髦ｲ陦帛ｼ� close縲�
- **貂ｬ隧ｦ鬩苓ｭ�**�壽眠蠅� `backend/test_conn_leak.py` 貂ｬ隧ｦ閻ｳ譛ｬ�瑚ｦ�搭豁｣蟶ｸ菴ｿ逕ｨ縲・xception 逋ｼ逕溘￣ool 閠礼孱菫晁ｭｷ遲� 5 鬆��ｴ譎ｯ�悟�謨ｸ騾夐℃縲�

## [2026-05-21] 蜈ｨ蝓溯ｼ牙�蜍慕吻闊�ｳ�侭蠎ｫ騾｣邱壽ｱ�蜆ｪ蛹�
- **蜑咲ｫｯ蜈ｨ蝓溯ｼ牙�蜍慕吻闊��占ｼ牙━蛹�**�壽眠蠅� `GlobalLoading` 蜈�ｻｶ�檎匳蜈･蠕瑚�蜍戊レ譎ｯ鬆占ｼ画園譛� OA 鬆�擇雉�侭縲�
- **蠕檎ｫｯ雉�侭蠎ｫ騾｣邱壽ｱ�蜆ｪ蛹�**�壼合邏夊� `psycopg2.pool.ThreadedConnectionPool`�形maxconn=10`縲�
- **(Hotfix) 菫ｮ蠕ｩ鬆占ｼ牙ｿｫ蜿冶�讓咏ｱ､蛻�鋤蝠城｡�**�壻ｿｮ蠕ｩ `api.js` 蠢ｫ蜿匁ｸ�ｩｺ蝠城｡瑚� `MessageCenter.jsx` 讓咏ｱ､遽ｩ驕ｸ譛ｪ髫ｨ OA 蛻�鋤逧�撫鬘後�

## [2026-05-20] 隶頑峩荳ｻ雉�侭蠎ｫ騾｣邱� URL
- **譖ｴ譁ｰ RDS_URL 騾｣邱夊ｨｭ螳�**��
  - 譖ｴ譁ｰ蠕檎ｫｯ `app.py`縲～db_utils.py`縲～endpoints/broadcast.py` 闊� `insert_test_data.py` 荳ｭ逧�ｸｻ雉�侭蠎ｫ騾｣邱壼ｭ嶺ｸｲ (`RDS_URL`)�梧隼轤ｺ譁ｰ謠蝉ｾ帷噪 Heroku PostgreSQL 雉�侭蠎ｫ縲�
  - **菫ｮ蠕ｩ SQLAlchemy 騾｣邱壼鵠螳夂嶌螳ｹ諤ｧ**�壼ｰ� `RDS_URL` 逧�｣邱壼鵠螳夐�ｭ逕ｱ `postgres://` 菫ｮ豁｣轤ｺ `postgresql://`縲りｧ｣豎ｺ SQLAlchemy 1.4+ 諡句� `NoSuchModuleError: Can't load plugin: sqlalchemy.dialects:postgres` 逧�福蜍募ｴｩ貎ｰ骭ｯ隱､縲�

## [2026-05-20] 蝨匁枚驕ｸ蝟ｮ metadata 螟夂ｧ滓宛驕ｷ遘ｻ闊�ｮ壽凾謗堤ｨ� Bug 菫ｮ蠕ｩ
- **螟夂ｧ滓宛雉�侭陦ｨ驕ｷ遘ｻ (`rich_menu_metadata:{appname}`)**��
  - 蟆�次譛� SQLAlchemy 髱懈�雉�侭陦ｨ `rich_menu_metadata` 諡��轤ｺ螟夂ｧ滓宛蜍墓�蜻ｽ蜷咲噪蜴溽函 SQL 陦ｨ譬ｼ `rich_menu_metadata:{appname}`�瑚�邉ｻ邨ｱ荳ｭ蜈ｶ莉匁･ｭ蜍呵｡ｨ�亥ｦ� `projects:{appname}`�牙多蜷崎ｦ冗ｯ�ｸ閾ｴ縲�
  - 蝨ｨ `endpoints/broadcast.py` 逧� `ensure_rds_tables(app_name)` 荳ｭ蜉�蜈･閾ｪ蜍募ｻｺ遶� `rich_menu_metadata:{appname}` 逧� SQL 螳夂ｾｩ�檎ｳｻ邨ｱ鬥匁ｬ｡蟄伜叙譎ょ叉閾ｪ蜍募ｮ梧�蟒ｺ陦ｨ縲�
  - 譁ｼ `models.py` 荳ｭ蟆� `RichMenuMetadata` SQLAlchemy Model 謨ｴ鬮碑ｨｻ隗｣�悟●豁｢菴ｿ逕ｨ蝟ｮ荳髱懈�雉�侭陦ｨ縲�
- **`richmenu.py` API 蜈ｨ髱｢驥肴ｧ�**��
  - 譁ｰ蠅� `get_t(base)` 蜃ｽ謨ｸ�瑚ｲ�雋ｬ隗｣譫� `g.current_app_name` 荳ｦ霑泌屓蟶ｶ譛� `appname` 蠕檎ｶｴ逧�尸蠑戊辧蛹�｣ｹ雉�侭陦ｨ蜷咲ｨｱ�悟酔譎りｧｸ逋ｼ `ensure_rds_tables` 閾ｪ蜍募ｻｺ陦ｨ縲�
  - 蟆� `GET/POST /metadata` 闊� `DELETE /metadata/<id>` 荳牙狗ｫｯ鮟橸ｼ悟ｾ� SQLAlchemy ORM 蜈ｨ髱｢謾ｹ蟇ｫ轤ｺ蝓ｺ譁ｼ `psycopg2` 逧�次逕� SQL 譟･隧｢�瑚ｮ蟇ｫ逶ｮ讓呎隼轤ｺ蜷� App 蟆亥ｱｬ逧�ｾ檎ｶｴ雉�侭陦ｨ縲�
  - 菫ｮ豁｣ `parse_local_naive` 譎ょ項隗｣譫� Bug�夊�迚域悽菴ｿ逕ｨ `.replace('Z', '')` 邊玲垓陬∝�譎ょ項�悟ｰ手� UTC 譎る俣陲ｫ逡ｶ謌仙床轣｣譎る俣蟄伜��碁�謌� 8 蟆乗凾譎ょｷｮ縲よ眠迚域悽豁｣遒ｺ蟆� UTC 譎る俣霓画鋤轤ｺ蜿ｰ轣｣譎る俣��TC+8�牙ｾ悟�莉･ naive datetime 蟄伜��梧�ｹ譛ｬ隗｣豎ｺ謗堤ｨ区凾髢灘￥蟾ｮ蝠城｡後�
- **`app.py` 閭梧勹謗堤ｨ倶ｻｻ蜍� `rich_menu_scheduler_processor` 驥肴ｧ�**��
  - 闊顔沿�夐″豁ｷ謇譛� `RichMenuMetadata` 邏骭�ｼ悟ｰ埼℃譛滄∈蝟ｮ逋ｼ騾∝�蝓� `DELETE` 謖�ｻ､�悟ｰ手�縲碁∈蝟ｮ A 驕取悄隗｣髯､縲咲噪蜷梧凾骭ｯ隱､貂�勁縲碁∈蝟ｮ B 豁｣蝨ｨ豢ｻ蜍穂ｸｭ縲咲噪鬆占ｨｭ驕ｸ蝟ｮ�育ｫｶ諷玖｡晉ｪ� Bug�峨�
  - 譁ｰ迚茨ｼ壻ｻ･ **OAConfig 轤ｺ蝟ｮ菴�**騾蝉ｸ陌慕炊�悟ｰ肴ｯ丞� App 蝓ｷ陦御ｻ･荳矩ｏ霈ｯ��
    1. 譟･隧｢ `rich_menu_metadata:{appname}` 蜿門ｾ玲園譛� published 荳疲怏譎る俣險ｭ螳夂噪驕ｸ蝟ｮ縲�
    2. 謇ｾ蜃ｺ縲梧㊨逕滓譜縲咲噪蜚ｯ荳驕ｸ蝟ｮ��start_time <= now_tw < end_time`�会ｼ瑚凶譛牙､壼狗ｬｦ蜷亥援蜿匁怙霑大福蜍慕噪��start_time` 譛螟ｧ閠�ｼ峨�
    3. 蠕� LINE API 蜿門ｾ礼岼蜑榊ｯｦ髫帷噪鬆占ｨｭ驕ｸ蝟ｮ ID縲�
    4. **髦ｲ遖ｦ諤ｧ豈泌ｰ�**�壽怏諛臥函謨磯∈蝟ｮ菴� LINE 鬆占ｨｭ ID 荳咲ｬｦ 竊� 蜻ｼ蜿ｫ POST 險ｭ螳夲ｼ帷┌諛臥函謨磯∈蝟ｮ荳� LINE 鬆占ｨｭ ID 螻ｬ譁ｼ譛ｬ邉ｻ邨ｱ邂｡逅�噪蟾ｲ遏･驕ｸ蝟ｮ 竊� 謇榊他蜿ｫ DELETE 蜊ｸ霈会ｼ碁亟豁｢隱､蛻ｪ螟夜Κ驕ｸ蝟ｮ縲�

## [2026-05-20] 螳｢謌ｶ荳ｭ蠢�ｷｨ霈ｯ螳｢謌ｶ蝓ｺ譛ｬ雉�侭蜉溯�
- **蠕檎ｫｯ譁ｰ蠅槫ｮ｢謌ｶ邱ｨ霈ｯ API**�壼惠 `backend/endpoints/customers.py` 荳ｭ譁ｰ蠅� `PUT /api/customers/<user_id>` 霍ｯ逕ｱ�悟庄謗･謾ｶ `name`縲～phone`縲～email`�御ｸｦ蛻ｩ逕ｨ螳牙� upsert 讖溷宛譖ｴ譁ｰ蛻ｰ `Private_var:{app_id}` 荳ｭ縲�
- **蜑咲ｫｯ蟇ｦ菴懃ｷｨ霈ｯ謖蛾�闊�ｰ剰ｦ也ｪ�**��
  - 蟆�ｮ｢謌ｶ蛻苓｡ｨ謫堺ｽ懈ｬ�ｽ堺ｸｭ逧�ｸ牙矩ｻ樊峩螟夐∈鬆�潔驤墓崛謠帷ぜ縲檎ｷｨ霈ｯ縲肴潔驤輔�
  - 譁ｰ蠅樒ｷｨ霈ｯ Modal 迢諷具ｼ碁ｻ樊投縲檎ｷｨ霈ｯ縲榊ｾ悟ｽ亥�蟆剰ｦ也ｪ暦ｼ悟｡ｫ蜈･隧ｲ螳｢謌ｶ逶ｮ蜑咲噪雉�侭縲�
  - 謠蝉ｾ帛錐遞ｱ縲∵焔讖溘�崕蟄蝉ｿ｡邂ｱ逧�ｷｨ霈ｯ霈ｸ蜈･譯�ｼ御ｻ･蜿翫悟┫蟄倥崎�縲悟叙豸医肴桃菴懶ｼ御ｸｦ蝨ｨ蜆ｲ蟄俶�蜉溷ｾ瑚�蜍墓峩譁ｰ蛻苓｡ｨ縲∵署遉ｺ謌仙粥險頑�縲�

## [2026-05-19] 邉ｻ邨ｱ逋ｻ蜈･鬮秘ｩ怜━蛹�
- **逋ｻ蜈･遲牙ｾ�虚逡ｫ闊�亟隴ｷ**�壼惠 `Login.jsx` 荳ｭ譁ｰ蠅樔ｺ� `isLoggingIn` 迢諷玖� `CircularProgress` 霈牙�蜍慕吻縲ら文菴ｿ逕ｨ閠�ｻ樊投 Google 逋ｻ蜈･荳ｦ騾ｲ蜈･鬩苓ｭ画ｵ∫ｨ区凾�梧怎髫ｱ阯冗匳蜈･謖蛾�荳ｦ鬘ｯ遉ｺ縲檎匳蜈･荳ｭ�瑚ｫ狗ｨ榊�...縲咲噪謠千､ｺ蜍慕吻�碁亟豁｢菴ｿ逕ｨ閠�屏逡ｫ髱｢譛ｪ蜊ｳ譎りｷｳ霓芽碁㍾隍�ｻ樊投騾�謌宣撼鬆先悄陦檎ぜ縲�
- **莉矩擇郢�ｫ比ｸｭ譁�惠蝨ｰ蛹�**�壼ｰ�匳蜈･鬆�擇逧�恭譁�署遉ｺ譁�ｭ暦ｼ亥ｦ� "Login", "Sign in with your Google account" 遲会ｼ牙�髱｢鄙ｻ隴ｯ荳ｦ譖ｴ譁ｰ轤ｺ郢�ｫ比ｸｭ譁�ｼ御ｻ･隨ｦ蜷域紛鬮皮ｳｻ邨ｱ隱樒ｳｻ縲�

## [2026-05-18] Flex 邱ｨ霈ｯ蝎ｨ闊�恂譁�∈蝟ｮ菫ｮ豁｣
- **蝨匁枚驕ｸ蝟ｮ髮吝ｿｫ蜿冶ｼ牙�蜆ｪ蛹�**�夂ぜ莠�ｧ｣豎ｺ蜷�恂譁�∈蝟ｮ蝨也援閾ｪ LINE 螳俶婿莨ｺ譛榊勣荳玖ｼ画･ｵ蜈ｶ邱ｩ諷｢逧�撫鬘鯉ｼ悟ｯｦ菴應ｺ�燕遶ｯ闊�ｾ檎ｫｯ逧�碁尸險俶�鬮泌ｿｫ蜿厄ｼ�ouble Memory Caching�峨肴ｩ溷宛��
  - **蜑咲ｫｯ蠢ｫ蜿�**�壼惠 `RichMenu.jsx` 讓｡邨��蟒ｺ遶句�蝓� `frontendImageCache`縲ゆｸ譌ｦ蝨也援荳玖ｼ画�蜉溷叉霓画鋤轤ｺ豌ｸ郤� Blob URL 荳ｦ莠井ｻ･蜆ｲ蟄假ｼ悟惠菴ｿ逕ｨ閠��謠幄ｦ門恂縲∵頗蟆区�驥崎｣晉ｵ�ｻｶ譎�**迸ｬ髢楢ｼ牙� (0ms 蟒ｶ驕ｲ)**�悟ｮ悟�荳埼㍾隍�髄蠕檎ｫｯ逋ｼ騾� HTTP 隲区ｱゅ�
  - **蠕檎ｫｯ蠢ｫ蜿�**�壼惠 `endpoints/richmenu.py` 蜈ｧ蟒ｺ遶句�蝓� `_IMAGE_CACHE` 險俶�鬮泌ｭ怜�縲ら文隨ｬ荳谺｡蜷� LINE 莨ｺ譛榊勣謌仙粥迯ｲ蜿門恂迚�ｽ榊�邨�凾�悟ｰ��螳ｹ闊� mimetype 蠢ｫ蜿冶�險俶�鬮費ｼ悟ｾ檎ｺ瑚ｫ区ｱら峩謗･逕ｱ蠢ｫ蜿門屓蛯ｳ�御ｽｿ霈牙�閠玲凾逕ｱ謨ｸ遘堤ｸｮ遏ｭ閾ｳ謨ｸ豈ｫ遘抵ｼ御ｸｦ閭ｽ蜷梧ｭ･譁ｼ蛻ｪ髯､驕ｸ蝟ｮ譎り�蜍墓ｸ�炊蠢ｫ蜿悶�
- **Flex 邱ｨ霈ｯ蝎ｨ遶ｶ諷玖�蝗樊ｺｯ菫ｮ蠕ｩ**�夊ｧ｣豎ｺ Flex 邱ｨ霈ｯ蝎ｨ蝨ｨ荳雁さ蝨也援譎ゑｼ瑚凶菴ｿ逕ｨ閠�酔譎るｲ陦悟�莉冶ｼｸ蜈･�亥ｦよ遠蟄暦ｼ会ｼ梧怎蝨ｨ蝨也援荳雁さ螳梧�荳ｦ逕｢逕� URL 蠕悟屓貅ｯ��ollback�我ｸｦ貂�ｩｺ蜈亥燕謇灘ｭ苓�荳雁さ邯ｲ蝮逧�ｫｶ諷句撫鬘後る城℃蠑募� `lastSavedJsonRef` 蠢ｫ蜿匁悽讖滓怙蠕悟┫蟄倡朽諷具ｼ悟ｮ檎ｾ朱仆譁ｷ辷ｶ蜈�ｻｶ髱槫酔豁･迢諷句屓豬∵園隗ｸ逋ｼ逧�険隱､譛ｬ讖滄㍾險ｭ縲�
- **蝨也援荳雁さ鬮秘ｩ苓ｦ冶ｦｺ蛹冶�髦ｲ隴ｷ**�壽名蝨也援荳雁さ譎ょｼ募� `isUploading` 迢諷玖�蠕ｮ蝙区雷霓牙虚逡ｫ��pinner�会ｼ御ｸｦ遖∫畑邯ｲ蝮谺�ｽ崎�荳雁さ謖蛾��碁亟豁｢菴ｿ逕ｨ閠�惠荳雁さ譛滄俣騾ｲ陦碁㍾隍�ｻ樊投謌冶ｼｸ蜈･�檎｢ｺ菫晉ｳｻ邨ｱ迢諷倶ｸ閾ｴ諤ｧ縲�
- **Flex 邱ｨ霈ｯ蝎ｨ讓咏ｱ､蜷梧ｭ･菫ｮ豁｣**�壻ｿｮ豁｣蝨ｨ鄒､逋ｼ險頑�菴ｿ逕ｨ Flex 邱ｨ霈ｯ蝎ｨ譎ゑｼ梧ｨ呵ｨｻ蟾ｲ譛画ｨ咏ｱ､蝨ｨ蜆ｲ蟄伜ｾ碁㍾譁ｰ髢句福譎よｶ亥､ｱ逧�撫鬘鯉ｼ井ｿｮ豁｣ `extractTags` 闊� `cleanPayload` 陌慕炊 LIFF URLs 邱ｨ遒ｼ逧�ｏ霈ｯ�峨�
- **Flex 邱ｨ霈ｯ蝎ｨ蝨也援鬆占ｦｽ**�壻ｿｮ豁｣蝨也援鬆占ｦｽ螟ｱ謨怜撫鬘鯉ｼ悟ｰ�ｽ比ｽ榊恂迚�峩謠帷ぜ謠蝉ｾ� `.png` 蜑ｯ讙泌錐荳皮┌豺ｷ蜥悟�螳ｹ髦ｻ謫狗噪 `dummyimage.com`縲�
- **蝨匁枚驕ｸ蝟ｮ霈牙�蜆ｪ蛹�**�壽眠蠅樣��擇蜈ｨ蝓溯ｼ牙�蜍慕吻 (`LoadingSpinner`)�碁∩蜈崎ｼ牙�譎ら吻髱｢蜊｡鬆薙�
- **蝨匁枚驕ｸ蝟ｮ蜿肴㊨蜆ｪ蛹�**�夊ｪｿ謨ｴ `handleEditMenu` 逧�撼蜷梧ｭ･陌慕炊驍剰ｼｯ�碁ｻ樊投縲梧衍逵九榊ｾ悟庄迸ｬ髢灘�謠幄ｦ門恂�御ｸ榊�陲ｫ蝨也援荳玖ｼ蛾仆蝪槭�
- **蝨匁枚驕ｸ蝟ｮ蟠ｩ貎ｰ菫ｮ蠕ｩ**�壻ｿｮ蠕ｩ鮟樊投縲梧眠蠅樣∈蝟ｮ縲肴凾�悟屏譛ｪ貂�ｩｺ蜈亥燕驕ｸ謫�ｹ句項蝪� (`selectedAreaIndex`) 蟆手�逧�ｶｲ鬆∝ｴｩ貎ｰ縲�
- **蝨匁枚驕ｸ蝟ｮ隗ｸ遒ｰ遽�恪險ｭ螳�**�夂ぜ蝨匁枚驕ｸ蝟ｮ邱ｨ霈ｯ鬆�擇陬憺ｽ� X 蠎ｧ讓吶〆 蠎ｧ讓吶∝ｯｬ蠎ｦ闊�ｫ伜ｺｦ逧�峩謗･霈ｸ蜈･譯�ｼ梧婿萓ｿ邊ｾ遒ｺ險ｭ螳夊ｧｸ遒ｰ遽�恪縲�
- **邯ｲ遶呎ｨ咎｡梧峩譁ｰ**�壼ｰ� `index.html` 荳ｭ逧� `<title>` 蠕� `frontend` 譖ｴ謾ｹ轤ｺ `superpages`縲�
- **蝨匁枚驕ｸ蝟ｮ霈牙�蜍慕吻蜆ｪ蛹�**�壼ｰ�次譛ｬ隕�搭謨ｴ蛟玖椶蟷慕噪霈牙�蜍慕吻邵ｮ蟆冗ｯ�恪閾ｳ驕ｸ蝟ｮ蛻苓｡ｨ蜊蝓滂ｼ瑚ｮ謎ｽｿ逕ｨ閠�惠雉�侭霈牙�譎ゆｻ榊庄謫堺ｽ憺�るΚ蟆手ｦｽ蛻苓�蟶ｳ陌溷�謠帙�
- **蝨匁枚驕ｸ蝟ｮ蜊蝪頑許諡牙粥閭ｽ**�壽眠蠅樊許譖ｳ闊�ｸｮ謾ｾ謾ｯ謠ｴ�御ｽｿ逕ｨ閠�樟蝨ｨ蜿ｯ莉･逶ｴ謗･蝨ｨ邱ｨ霈ｯ蜊蝪贋ｸ頑許諡臥ｧｻ蜍穂ｽ咲ｽｮ�梧�騾城℃蜿ｳ荳玖ｧ堤噪謗ｧ蛻ｶ鮟樊許諡芽ｪｿ謨ｴ蟇ｬ鬮假ｼ檎┌髴蜒��騾城℃霈ｸ蜈･譯�ｿｮ謾ｹ縲�
- **蝨匁枚驕ｸ蝟ｮ騾｣邨先ｨ咏ｱ､謾ｯ謠ｴ**�壼惠蝨匁枚驕ｸ蝟ｮ逧�碁幕蝠滄｣邨�(URI)縲榊虚菴應ｸｭ蜉�蜈･讓咏ｱ､驕ｸ謫�粥閭ｽ縲ょ惠蜷梧ｭ･閾ｳ LINE API 譎ゑｼ檎ｳｻ邨ｱ譛��蜍墓胴蜿� OA 險ｭ螳夂噪 App Name 荳ｦ蟆�ｶｲ蝮霓画鋤轤ｺ髯�ｸｶ讓咏ｱ､逧� LIFF 霍ｳ霓蛾｣邨� (`https://liff.line.me/...`)�悟ｯｦ迴ｾ蝨匁枚驕ｸ蝟ｮ鮟樊投霑ｽ雹､縲�
- **髣憺嵯蟄怜屓隕� (豕募援陦ｨ) 莉矩擇蜈ｨ髱｢鄙ｻ譁ｰ**�壼ｰ�ｷ･遞句ｰ主髄逧�梧ｳ募援陦ｨ險ｭ險医榊�髱｢驥肴眠險ｭ險育ぜ髱｢蜷題｡碁換闊��驕倶ｺｺ蜩｡逧� CRM 鬚ｨ譬ｼ縲碁梨骰ｵ蟄怜屓隕�榊粥閭ｽ縲ょｼ募�蜈ｩ螻､蠑剰ｳ�ｨ頑楔讒� (蛻苓｡ｨ轢剰ｦｽ闊�粍鬆∫ｷｨ霈ｯ)�碁坡阯丞ｺ募ｱ､謚陦灘錐隧� (螯ゆｻｻ蜍� ID縲＿_bank縲∬ｦ丞援隱樊ｳ慕ｭ�)�御ｸｦ蟆�ｰ｡譏捺ｨ｡蠑冗ｰ｡蛹也ぜ蜒�剞邂｡逅��ｸ蠢�ｧｸ逋ｼ隕丞援�悟､ｧ蟷�剄菴惹ｽｿ逕ｨ閠�桃菴憺摩讙ｻ縲�
- **鄒､逋ｼ險頑�鬆占ｦｽ蜆ｪ蛹�**�壻ｿｮ謾ｹ鄒､逋ｼ險頑�蛻苓｡ｨ荳ｭ逧�瑚ｨ頑�蜈ｧ螳ｹ鬆占ｦｽ縲榊項蝪奇ｼ檎ぜ髦ｲ豁｢驕朱聞逧�枚蟄苓ｨ頑�遐ｴ螢樒沿髱｢邨先ｧ具ｼ檎樟蝨ｨ蜒�怎邨ｱ荳鬘ｯ遉ｺ險頑�鬘槫梛 (萓句ｦゑｼ壽枚蟄苓ｨ頑�縲∝恂迚�ｨ頑�縲∝恂譁�ｨ頑�)縲�
- **鄒､逋ｼ險頑�隶蜿冶�譁ｰ蠅樊譜閭ｽ螟ｧ蟷�署蜊�**��
  - **雉�侭蠎ｫ邏｢蠑募━蛹�**�壼惠蠕檎ｫｯ螟壼ｰ域｡郁ｳ�侭蠎ｫ逧� `history:{app_id}` 荳雁ｻｺ遶� `(user_id, category, timestamp DESC)` 闊� `(user_id, timestamp DESC)` 邏｢蠑包ｼ帛惠 `Private_var:{app_id}` 荳雁ｻｺ遶� `(name)` 闊� `(user_id, name)` 邏｢蠑包ｼ帛惠 `QA_bank:{app_id}` 荳雁ｻｺ遶� `(tag)` 邏｢蠑輔る吝ｰ�次譛ｬ O(N * H) 隍�屆蠎ｦ逧�檎ｯｩ驕ｸ豢ｻ霄榊･ｽ蜿玖�蜊ｳ譎�/謗堤ｨ句ｻ｣謦ｭ蜿礼慇縲堺ｹ区�ｸ蠢�衍隧｢閠玲凾�悟ｾ槫香蟷ｾ遘堤椪髢鍋ｸｮ遏ｭ閾ｳ豈ｫ遘堤ｴ夲ｼ瑚ｧ｣豎ｺ莠�ｻ｣謦ｭ蛻苓｡ｨ闊�眠蠅樒ｾ､逋ｼ蜆ｲ蟄倬℃諷｢逧�譜閭ｽ逑ｶ鬆ｸ縲�
  - **遘ｻ髯､蜀鈴､倩ｳ�侭蠎ｫ騾｣邱�**�夐㍾讒� `/api/broadcast/` (GET) 蟒｣謦ｭ蛻苓｡ｨ迢諷区�ｸ蟆� (Status Reconciliation) 遞句ｼ擾ｼ檎ｧｻ髯､驕守ｨ倶ｸｭ譛ｪ菴ｿ逕ｨ菴�ｫ伜ｺｦ閠玲凾逧� `conn_oa` 霈泌勧雉�侭蠎ｫ騾｣邱壼ｻｺ遶句虚菴懶ｼ碁｡ｯ闡礼ｸｮ遏ｭ莠�ｻ｣謦ｭ蛻苓｡ｨ逧� API 蝗槫さ譎る俣縲�
  - **鄒､逋ｼ逋ｼ騾�撼蜷梧ｭ･闊�朽諷句叉譎ょ屓鬣句━蛹�**�夐㍾讒句燕遶ｯ逋ｼ騾∫ｾ､逋ｼ險頑�逧�朽諷玖ｽ画鋤闊���擇霍ｳ霓蛾ｏ霈ｯ縲�
    1. 逡ｶ菴ｿ逕ｨ閠�ｻ樊投縲悟┫蟄倅ｸｦ逋ｼ騾√榊ｾ鯉ｼ檎ｫ句叉蟆��迢諷句ｭ倡ぜ `sending` (逋ｼ騾∽ｸｭ)�御ｽｿ蜈ｶ蜊ｳ萓ｿ蝨ｨ閭梧勹蝓ｷ陦御ｸｭ荵溯�遶句綾蝨ｨ蛻苓｡ｨ陲ｫ逵句芦縲�
    2. 逋ｼ騾∵欠莉､ `/execute` 謾ｹ轤ｺ髱槫酔豁･閭梧勹蝓ｷ陦鯉ｼ御ｸ�**蠕ｹ蠎慕ｧｻ髯､蜈ｨ陞｢蟷募濠騾乗�驕ｮ鄂ｩ (Overlay) 隕�搭螻､**�碁ｻ樊投蠕碁��擇譛�**遘定ｷｳ霓�**蝗樒ｾ､逋ｼ蛻苓｡ｨ�檎ｵｦ莠井ｽｿ逕ｨ閠�怙霈暮㍼縲∵ｵ∵圓逧�ｫ秘ｩ励�
    3. 辟｡隲匁怙蠕梧弍縲檎ｫ句叉逋ｼ騾√阪√檎｢ｺ隱埼�千ｴ�賜遞九埼ｄ譏ｯ縲御ｸｭ騾泌┫蟄倩拷遞ｿ縲搾ｼ檎ｳｻ邨ｱ逧�怎**閾ｪ蜍戊ｷｳ霓牙屓鄒､逋ｼ險頑�蛻苓｡ｨ�御ｸｦ驥崎ｨｭ蛻��∬�縲悟�驛ｨ蟒｣謦ｭ (All)縲榊�鬆�**�檎｢ｺ菫晄眠逋ｼ襍ｷ謌匁眠蠅槫芦荳蜊顔噪莉ｻ蜍� 100% 迸ｬ髢灘争迴ｾ蝨ｨ貂�粍荳ｭ縲�
    4. **謖蛾�蜈ｧ蠏悟ｾｮ蝙玖ｼ牙�蜍慕吻 (Button Micro-Interactions)**�夂ぜ謇譛峨悟┫蟄倩拷遞ｿ縲崎�縲檎匸騾�/謗堤ｨ九肴潔驤募�蠏悟ｾｮ蝙� `CircularProgress` 譌玖ｽ芽ｼ牙�蜍慕吻�悟惠鮟樊投蠕梧潔驤墓怎隶顔ぜ縲悟┫蟄倅ｸｭ...縲�/縲瑚剳逅�ｸｭ...縲堺ｸｦ鬘ｯ遉ｺ譌玖ｽ臥音謨茨ｼ梧署萓帷ｲｾ邱ｻ逧�ｲ蠎ｦ蝗樣･具ｼ悟ｾｹ蠎暮∩蜈堺ｽｿ逕ｨ閠�ｪ､莉･轤ｺ逡ｶ讖溘�
    5. **辟｡諢滓匱諷ｧ蜊ｳ譎りｼｪ隧｢ (Zero-Resource Live Polling)**�壼惠蜑咲ｫｯ蜉�蜈･縲檎匸騾∽ｸｭ縲咲朽諷句�貂ｬ縲�**蜒�文**蛻苓｡ｨ荳ｭ蟄伜惠迢諷狗ぜ縲檎匸騾∽ｸｭ...縲咲噪莉ｻ蜍呎凾�梧燕譛�福逕ｨ豈� 3 遘剃ｸ谺｡逧�･ｵ霈暮㍼蠕檎ｫｯ迢諷玖ｼｪ隧｢�御ｸ譌ｦ迢諷句�驛ｨ隶顔ぜ縲悟ｷｲ逋ｼ騾√搾ｼ瑚ｼｪ隧｢譛�**閾ｪ蜍募ｮ悟�髣憺哩**縲る咎�蜷井ｺ� `fetchIdRef` 隲区ｱらｫｶ諷句ｮ郁｡幢ｼ御ｿ晞囿莠�ｮ悟�蜊ｳ譎ゆｸ皮┌螟夐､倬幕驫ｷ逧�朽諷区峩譁ｰ�悟ｾｹ蠎戊ｧ｣豎ｺ雉�侭蠎ｫ蟾ｲ謾ｹ菴�ｶｲ鬆∝ｾ井ｹ�燕隶顔噪蝠城｡後�
    6. 鄒､逋ｼ蜊｡迚�朽諷区ｨ咏ｱ､譛ｬ蝨ｰ蛹匁隼轤ｺ郢�ｫ比ｸｭ譁�ｼ磯｡ｯ遉ｺ�壼ｷｲ逋ｼ騾√∫匸騾∽ｸｭ...縲∝ｷｲ謗堤ｨ九∬拷遞ｿ�会ｼ梧署萓帶･ｵ閾ｴ鬆�圓荳泌ｮ悟�蜈咲ｭ牙ｾ�噪 CRM 陦碁換鬮秘ｩ励�

## [2026-05-18] 菫ｮ豁｣逋ｻ蜈･髴隕∝�谺｡逧�撼蜷梧ｭ･霍ｯ逕ｱ霓牙髄蝠城｡�
- **遘ｻ髯､貂�炊**:
  - 遘ｻ髯､荳榊�菴ｿ逕ｨ逧� `web-dashboard` 雉�侭螟ｾ (蜴溷�逕ｨ菴懃匳蜈･邉ｻ邨ｱ逧�純閠�)縲�
- **蜑咲ｫｯ迢諷玖�霍ｯ逕ｱ驍剰ｼｯ菫ｮ豁｣ (Authentication Flow Fix)**:
  - 菫ｮ豁｣ `AuthContext.jsx` 荳ｭ `fetchMyOAs` 譛ｪ陲ｫ `await` 逧�撼蜷梧ｭ･蝠城｡後る呵ｧ｣豎ｺ莠�ｽｿ逕ｨ閠��蜉滄城℃ Google 逋ｻ蜈･蠕鯉ｼ悟屏諛臥畑遞句ｼ丞ｰ壽悴蜿門ｾ怜ｰ域｡� (OA) 蛻苓｡ｨ�瑚悟惠霍ｳ霓牙芦 Dashboard 譎ょ処陲ｫ `App.jsx` 骭ｯ隱､蟆主髄蝗� `/login` 逧�撫鬘後�
  - 菫ｮ豁｣ `App.jsx` 逧�ｷｯ逕ｱ驍剰ｼｯ�夂文蟾ｲ逋ｻ蜈･ (`isAuthenticated=true`) 菴�ｰ域｡亥�陦ｨ轤ｺ遨ｺ譎ゑｼ御ｸ榊�蟆�ｽｿ逕ｨ閠�㍾譁ｰ蟆主髄蝗樒匳蜈･鬆�擇騾�謌千┌髯占ｿｴ蝨茨ｼ瑚梧弍鬘ｯ遉ｺ縲梧ｲ呈怏蜿ｯ逕ｨ逧�ｰ域｡域�谺企剞�瑚ｫ玖�郢ｫ邂｡逅�藤縲ゅ咲噪謠千､ｺ逡ｫ髱｢縲�

## [2026-05-12] 雉�侭蠎ｫ騾｣邱夂ｩｩ螳壽ｧ闊�譜閭ｽ蜆ｪ蛹�
- **雉�侭蠎ｫ騾｣邱壽ｱ� (Connection Pooling) 蜆ｪ蛹�**:
  - 蟇ｦ菴憺寔荳ｭ蠑� ThreadedConnectionPool 邂｡逅�ｼ悟､ｧ蟷�剄菴手ｳ�侭蠎ｫ髢句福闊�梨髢蛾｣邱夂噪髢矩換縲�
  - 髯仙宛蝟ｮ荳蟷ｳ蜿ｰ (OA) 譛螟ｧ騾｣邱壽丙轤ｺ 10�檎ｸｽ RDS 騾｣邱壽丙逕ｱ 50 隱ｿ髯崎� 20�碁∩蜈崎ｶ�℃ AWS RDS 蟇ｦ鬮秘剞蛻ｶ縲�
  - 遘ｻ髯､縲碁｣邱壼､ｱ謨怜ｾ梧隼逕ｨ逶ｴ謗･騾｣邱壹咲噪蜊ｱ髫ｪ讖溷宛�梧隼轤ｺ諡句�蜿句埋骭ｯ隱､�碁亟豁｢雉�侭蠎ｫ髮ｪ蟠ｩ縲�
- **RDS 陦ｨ譬ｼ讙｢譟･蠢ｫ蜿匁ｩ溷宛**:
  - 蟇ｦ菴� `_ENSURED_TABLES` 蜈ｨ蝓溷ｿｫ蜿厄ｼ碁∩蜈肴ｯ丞� API 隲区ｱる㍾隍�衍隧｢ `information_schema.tables`縲�
- **雉�侭蠎ｫ遨ｩ螳壽ｧ闊�｣邱夂ｮ｡逅�**:
  - 蟒ｺ遶� `backend/db_utils.py` 髮�ｸｭ邂｡逅�ｳ�侭蠎ｫ騾｣邱壽ｱ��瑚ｧ｣豎ｺ讓｡邨�俣逧�ｾｪ迺ｰ蠑慕畑 (Circular Import) 蝠城｡後�
  - 蜈ｨ髱｢遘ｻ髯､蜷� Blueprint 荳ｭ逧�ｧ∵怏 `get_db_connection` 蟇ｦ菴懶ｼ檎ｵｱ荳菴ｿ逕ｨ騾｣邱壽ｱ�邂｡逅��
  - 蠑ｷ蛻ｶ謇譛芽ｳ�侭蠎ｫ謫堺ｽ憺ｲ蜈･ `try...finally` 蜊蝪奇ｼ檎｢ｺ菫晞｣邱壼惠莉ｻ菴墓ュ豕∽ｸ具ｼ亥桁諡ｬ萓句､也匸逕滓凾�蛾�閭ｽ豁｣遒ｺ豁ｸ驍��豎�荳ｭ�梧撩邨暮｣邱壼､匁ｴｩ (Connection Leak)縲�
  - 險ｭ螳� RDS 騾｣邱壽ｱ�荳企剞轤ｺ 2�悟推遘滓宛 (OA) 騾｣邱壽ｱ�荳企剞轤ｺ 2�御ｸｦ邵ｮ貂� SQLAlchemy 豎�螟ｧ蟆上よｭ､隱ｿ謨ｴ菫る�蟆� Heroku Postgres 20 蛟矩｣邱夂噪遑ｬ鬮秘剞蛻ｶ騾ｲ陦悟━蛹厄ｼ御ｻ･遒ｺ菫晁�蜈ｶ莉� 14 蛟句�莠ｫ蟆域｡亥柱蟷ｳ蜈ｱ蟄假ｼ碁亟豁｢ Superpages 菴皮畑驕主､夊ｳ�ｺ仙ｰ手�邉ｻ邨ｱ蟠ｩ貎ｰ縲�
- **菴ｿ逕ｨ閠�ｫ秘ｩ怜━蛹�**:
  - 蟆�橿陦捺ｧ逧�瑚ｳ�侭蠎ｫ騾｣邱夐℃螟壹肴�縲訓ool is full縲榊�ｱ骭ｯ險頑�譖ｴ謾ｹ轤ｺ譖ｴ騾壻ｿ礼噪縲檎ｳｻ邨ｱ郢∝ｿ呻ｼ瑚ｫ狗ｨ榊ｾ悟�隧ｦ縲搾ｼ梧署蜊�撼謚陦謎ｺｺ蜩｡逧�務隶鬮秘ｩ励�
- **蜉溯�遘ｻ髯､**:
  - 遘ｻ髯､縲梧歓迯守ｮ｡逅�埼��擇闊�嶌髣懷粥閭ｽ�悟桁蜷ｫ蜑咲ｫｯ `PrizeStatus.jsx` 鬆�擇縲∬ｷｯ逕ｱ險ｭ螳壼所蠕檎ｫｯ閾ｪ蜍募�蟋句喧雉�侭縲�

## [2026-05-08] 閾ｪ蜍墓羅遞区賜遞句━蛹冶� UX 謠仙合
- **謗堤ｨ矩俣髫疲髪謠ｴ蟷ｴ闊�怦**:
  - 蝨ｨ譁ｰ蠅樊�邱ｨ霈ｯ閾ｪ蜍墓羅遞区賜遞区凾�碁俣髫疲凾髢楢ｨｭ螳壽眠蠅槭悟ｹｴ縲崎�縲梧怦縲崎ｼｸ蜈･鬆�ｼ井ｻ･ 1 蟷ｴ = 365 螟ｩ, 1 譛� = 30 螟ｩ險育ｮ暦ｼ会ｼ梧署萓帶峩髟ｷ譛溽噪謗ｨ謦ｭ隕丞潟閭ｽ蜉帙�
- **邱ｨ霈ｯ謗堤ｨ� UX 蜆ｪ蛹�**:
  - 蝨ｨ邱ｨ霈ｯ閾ｪ蜍墓羅遞区賜遞区凾�梧潔荳狗｢ｺ隱榊ｾ梧怎鬘ｯ遉ｺ縲悟┫蟄倅ｸｭ...縲崎ｼ牙�迢諷具ｼ御ｸｦ骼門ｮ壽桃菴懈潔驤穂ｻ･髦ｲ豁｢驥崎､�署莠､縲�
- **鬆占ｦｽ譌･譛滄｡ｯ遉ｺ蜆ｪ蛹�**:
  - 閾ｪ蜍墓羅遞矩�占ｦｽ荳ｭ逧��占ｨ育匸騾∵凾髢鍋樟蝨ｨ蛹�性縲悟ｹｴ莉ｽ縲埼｡ｯ遉ｺ�梧婿萓ｿ譟･逵矩聞譛滓賜遞九�

## [2026-05-08] Standardizing Flex Redirect Architecture
- **Flex Message Editor Refactor**:
  - Implemented dynamic `app_name` and `oaId` injection for all generated outbound links.
  - Standardized LIFF-based redirection for links with tag assignment.
  - Unified all redirection logic to route through the centralized `/api/redirect` endpoint.
  - Removed legacy `<%m.user_id%>` placeholders to leverage LIFF-native userId retrieval.

## [2026-04-30]
### Added
- **豕募援陦ｨ莉ｻ蜍吝喧蜆陦ｨ譚ｿ**: 轤ｺ縲梧ｳ募援陦ｨ險ｭ險医咲噪邁｡譏捺ｨ｡蠑丞ｯｦ菴懷�譁ｰ逧�ｻｻ蜍吝今迚� UI�梧髪謠ｴ譌･譛溷項髢薙∵ｯ乗律譎よｮｵ闊�ｨ咏ｱ､閾ｪ蜍募喧險ｭ螳壹�
- **蝨匁枚驕ｸ蝟ｮ LIFF 讓咏ｱ､霑ｽ雹､**: 謾ｯ謠ｴ蝨ｨ蝨匁枚驕ｸ蝟ｮ逧�｣邨仙虚菴應ｸｭ逶ｴ謗･險ｭ螳壽ｨ咏ｱ､�檎ｳｻ邨ｱ閾ｪ蜍慕函謌� LIFF 莉｣逅�｣邨舌�
- 蜷梧ｭ･ `deploy-heroku` 蛻�髪荳顔噪蜍墓�迺ｰ蠅�ｮ頑丙譫ｶ讒句屓 `main` 蛻�髪縲�
- 譁ｼ `docker-compose.yml` 蠑募� `.env` 隶頑丙謗幄ｼ会ｼ瑚ｮ捺悽蝨ｰ Docker 迺ｰ蠅�庄螳檎ｾ主ｰ肴磁髮ｲ遶ｯ譫ｶ讒玖御ｸ堺ｾ晁ｳｴ遑ｬ邱ｨ遒ｼ縲�
- 譁ｰ蠅� `example.env` 謠蝉ｾ帶悽蝨ｰ驛ｨ鄂ｲ闊�ｮ頑丙險ｭ螳夂ｯ�悽縲�
- 蟆� `.env` 蛻怜� `.gitignore` 莉･髦ｲ豁｢謨乗─雉�ｨ雁､匁ｴｩ縲�

### Changed
- **蝨匁枚驕ｸ蝟ｮ莉矩擇蜆ｪ蛹�**: 遘ｻ髯､ Postback 蜍穂ｽ憺｡槫梛�御ｸｦ蟆�瑚ｷｳ霓臥ｶｲ鬆√肴峩蜷咲ぜ縲碁幕蝠滄｣邨舌堺ｻ･隨ｦ蜷井ｽｿ逕ｨ閠�ｿ呈�縲�
- **豕募援陦ｨ邁｡譏捺ｨ｡蠑城㍾讒�**: 蟆�次譛ｬ逧�｡ｨ譬ｼ隕門恂謾ｹ轤ｺ蜊｡迚�ｼ丈ｻｻ蜍咏ｮ｡逅�ｼ梧署蜊�撼謚陦謎ｺｺ蜩｡逧�ｷｨ霈ｯ謨育紫縲�

## [2026-01-29]

### Changed - UI/UX Improvements
- **蟆域｡郁�謗堤ｨ狗ｮ｡逅� (Project & Schedule Management)**:
    - **蟆手ｦｽ蜆ｪ蛹�**: 鮟樊投蟆域｡亥�陦ｨ荳ｭ逧�ｰ域｡亥錐遞ｱ蜿ｯ逶ｴ謗･霍ｳ霓芽�謗堤ｨ矩��擇荳ｦ閾ｪ蜍暮℃豼ｾ隧ｲ蟆域｡医�
    - **謗堤ｨ句�陦ｨ**: 譁ｰ蠅樊賜遞狗ｸｽ謨ｸ邨ｱ險磯｡ｯ遉ｺ縲�
    - **霈ｸ蜈･莉矩擇隱ｿ謨ｴ**: 
        - 菫ｮ豁｣荳ｦ蜉�螟ｧ縲碁俣髫疲凾髢薙崎ｼｸ蜈･譯�ｯｬ蠎ｦ�檎｢ｺ菫晄丙蛟ｼ貂�匆蜿ｯ隕具ｼ亥桁蜷ｫ譁ｰ蠅櫁�邱ｨ霈ｯ讓｡蠑擾ｼ峨�
        - 菫ｮ豁｣縲悟�髏倥咲┌豕戊ｪｿ謨ｴ逧�撫鬘後�
        - 蜉�螟ｧ縲悟┫蟄�/蜿匁ｶ医肴潔驤募ｯｬ蠎ｦ莉･蛻ｩ鮟樊投縲�
    - **隕冶ｦｺ邁｡蛹�**: 
        - 髫ｱ阯剰｡ｨ譬ｼ荳ｭ逧� Database ID 谺�ｽ阪�
        - 髫ｱ阯� Rich Message 逧� `QA|` 蜑咲ｶｴ讓咏ｱ､�御ｸｦ遘ｻ髯､邱ｨ霈ｯ蝎ｨ荳ｭ逧�橿陦鍋畑隱� (`QA_bank`)縲�
    - **Bug Fix**: 
        - 菫ｮ豁｣縲梧眠蠅樊賜遞九肴凾�碁俣髫疲凾髢捺ｬ�ｽ榊屏蟇ｬ蠎ｦ荳崎ｶｳ蟆手�辟｡豕墓ｭ｣蟶ｸ鬘ｯ遉ｺ闊�ｼｸ蜈･逧�撫鬘後�
        - 菫ｮ豁｣蟆域｡亥錐遞ｱ蜿ｯ轤ｺ遨ｺ逧�険隱､�梧眠蠅槫ｿ�｡ｫ鬩苓ｭ峨�
        - 菫ｮ豁｣譁ｰ蠅樊賜遞区凾�檎峩謗･霈ｸ蜈･逧�枚蟄苓ｨ頑�譛ｪ閭ｽ豁｣遒ｺ蛯ｳ驕櫁�騾ｲ髫守ｷｨ霈ｯ蝎ｨ逧�撫鬘後�
        - **險頑�譬ｼ蠑冗ｵｱ荳**: 蝨ｨ縲梧眠蠅�/邱ｨ霈ｯ謗堤ｨ九肴凾�瑚凶逶ｴ謗･霈ｸ蜈･邏疲枚蟄苓ｨ頑��檎ｳｻ邨ｱ譛�名蜆ｲ蟄俶凾閾ｪ蜍募ｰ��霓画鋤轤ｺ Rich Message (QA Bank 鬆�岼)�御ｸｦ逕｢逕溷ｰ肴㊨讓咏ｱ､ (`QA|cron_{蜊ｳ譎�D}`)�檎｢ｺ菫晁ｨ頑�譬ｼ蠑冗噪荳閾ｴ諤ｧ縲�

## [2026-01-27]

### Changed
- **謗堤ｨ玖ｨｭ螳� (Schedule Settings)**:
    - **UI 謾ｹ濶ｯ**: 蝨ｨ譁ｰ蠅櫁�邱ｨ霈ｯ謗堤ｨ区凾�後碁俣髫疲凾髢薙肴ｬ�ｽ咲罰蜴滓悽逧�粍荳霈ｸ蜈･譯�隼轤ｺ縲悟､ｩ縲阪√梧凾縲阪√悟�縲堺ｸ牙狗昏遶狗噪謨ｴ謨ｸ霈ｸ蜈･譯��
    - **鬘ｯ遉ｺ蜆ｪ蛹�**: 謗堤ｨ句�陦ｨ荳ｭ逧�俣髫疲凾髢馴｡ｯ遉ｺ譬ｼ蠑乗隼轤ｺ "X螟ｩ Y蟆乗凾 Z蛻�"縲�
    - 豁､隶頑峩菫晄戟蠕檎ｫｯ雉�侭譬ｼ蠑� (Total Hours) 荳崎ｮ奇ｼ悟ュ蝨ｨ蜑咲ｫｯ騾ｲ陦瑚ｽ画鋤�檎｢ｺ菫晁�闊頑怏雉�侭逧�嶌螳ｹ諤ｧ縲�

## [2026-01-23]

### Changed
- **蟆域｡郁�謗堤ｨ狗ｮ｡逅� (Projects)**:
    - **迢諷矩ｏ霈ｯ譖ｴ譁ｰ**: 蟆域｡育朽諷狗ｴｰ蛻�ぜ 邱ｨ霈ｯ荳ｭ縲∝ｷｲ謗堤ｨ九�ｲ陦御ｸｭ縲∝ｷｲ證ｫ蛛懊∝ｷｲ螳梧�縲∝ｷｲ邨よｭ｢�御ｸｦ逕ｱ蠕檎ｫｯ萓晄答譎る俣闊�福逕ｨ迢諷玖�蜍戊ｨ育ｮ励�
    - **譁ｰ蠅樣肩鮟櫁ｨｭ螳� (Anchor Setting)**: 謾ｯ謠ｴ縲檎ｫ句叉隗ｸ逋ｼ縲崎�縲梧ｯ城ｱ迚ｹ螳壽凾髢� (螯るｱ蜈ｭ 18:00)縲崎ｧｸ逋ｼ縲�
    - **譁ｰ蠅樔ｼ醍悛譎る俣 (Dormancy Time)**: 蜿ｯ險ｭ螳壽ｯ乗律荳咲匸騾∬ｨ頑�逧�凾谿ｵ (螯� 23:00~08:00)縲�
    - **雉�侭蠎ｫ隶頑峩**: `projects` 雉�侭陦ｨ譁ｰ蠅� `anchor_config` 闊� `dormancy_config` 谺�ｽ� (JSONB)縲�


## [2026-01-07]

### Added
- 蟒ｺ遶� `docs` 雉�侭螟ｾ荳ｦ蟆� `ARCHITECTURE.md` 遘ｻ蜈･縲�
- 蟒ｺ遶� `CHANGELOG.md` 逕ｨ譁ｼ邏骭�ｰ域｡郁ｮ頑峩縲�
- **蟆域｡亥純闊�畑謌ｶ**:
    - 蠕檎ｫｯ譁ｰ蠅� `/api/projects/<id>/users` 謗･蜿｣�悟ｾ� `cron_table` 蜿門ｾ怜純闊�畑謌ｶ縲�
    - 蜑咲ｫｯ `Projects.jsx` 譁ｰ蠅槭悟純闊�畑謌ｶ縲榊�鬆�ｼ悟庄譟･逵句推蟆域｡育噪菴ｿ逕ｨ閠��
    - 譁ｰ蠅槭梧焔蜍募刈蜈･逕ｨ謌ｶ縲肴潔驤包ｼ瑚ｧｸ逋ｼ `iup|{project_id}` 謖�ｻ､縲�
- **螳壽凾隗ｸ逋ｼ莠倶ｻｶ**:
    - 雉�侭蠎ｫ譁ｰ蠅� `scheduled_events` 雉�侭陦ｨ�域髪謠ｴ `interval_hours` 闊� `last_executed_at`�峨�
    - 蠕檎ｫｯ蟇ｦ菴懆レ譎ｯ蝓ｷ陦檎ｷ抵ｼ梧�ｹ謫夊ｨｭ螳壻ｹ九碁囈螟壻ｹ�ｧｸ逋ｼ荳谺｡ (蟆乗凾)縲崎�蜍戊ｨ育ｮ嶺ｸｦ蝓ｷ陦後�
    - 蜑咲ｫｯ譁ｰ蠅槭悟ｮ壽凾隗ｸ逋ｼ縲埼��擇�梧髪謠ｴ險ｭ螳夐俣髫疲凾髢楢�譟･逵区怙蠕悟濤陦檎ｴ骭��
- **迯主刀譟･隧｢鬆�擇**:
    - 蠕檎ｫｯ譁ｰ蠅� `/api/tickets` 謗･蜿｣�悟ｾ� `ticket_table` 蜿門ｾ礼克蜩∽ｸｭ迯守朽豕√�
    - 蜑咲ｫｯ譁ｰ蠅� `PrizeStatus.jsx` 鬆�擇�碁｡ｯ遉ｺ迯主刀闊�ｸｭ迯手� ID縲�
    - 謠蝉ｾ幃♀謌ｲ謗ｧ蛻ｶ謖蛾��亥福蜍輔∵歓螟ｧ迯弱�梨髢峨∵告蜃ｺ縲∵眠蠅橸ｼ会ｼ御ｸｦ謨ｴ蜷� Socket.io 隗ｸ逋ｼ謖�ｻ､縲�

### Documentation
- 驥肴紛譁�ｻｶ譫ｶ讒九�

## [2026-05-22] - Support Heroku Unified Deployment
- 譁ｰ蠅樊�ｹ逶ｮ骭� `Procfile`縲～package.json` 闊� `requirements.txt` 莉･謾ｯ謠ｴ Heroku Multi-Buildpack 驛ｨ鄂ｲ縲�
- 菫ｮ謾ｹ `backend/app.py`�悟刈蜈･莨ｺ譛� `frontend/dist` 髱懈�讙疲｡育噪蜉溯�闊� Catch-all 霍ｯ逕ｱ縲�

## [2026-05-22] - Refactor Hardcoded URLs to Config Vars
- 遘ｻ髯､ `backend/app.py` 闊� `backend/utils/socket_utils.py` 荳ｭ謇譛牙ｯｫ豁ｻ逧�ｼｺ譛榊勣菴榊捩闊�ｳ�侭蠎ｫ蟇�｢ｼ縲�
- 蟆主�迺ｰ蠅�ｮ頑丙 (Config Vars) 謗ｧ蛻ｶ讖溷ｯ��迺ｰ蠅�嶌萓晁ｨｭ螳夲ｼ啻DATABASE_URL`, `LEGACY_DB_URL`, `WS_URL`, `CORS_ORIGINS`縲�

## [2026-06-04] - 邉ｻ邨ｱ貂ｬ隧ｦ鬆�擇闊� GitHub 險ｭ螳夐㍾讒�
### Added
- backend/endpoints/test_runner.py: 譁ｰ蠅樣�占ｨｭ貂ｬ隧ｦ譯井ｾ� DEFAULT_TEST_CASES�悟桁蜷ｫ蠕� Q_bank:dreammmbot 謠仙叙荵� 24 遲�ｳ�侭闊� Sensor 荳ｲ謗･逧�屓隕��螳ｹ縲�
- backend/endpoints/test_runner.py: 蟇ｦ菴� expected_content 豈泌ｰ埼ｏ霈ｯ�梧髪謠ｴ蜍墓�譁�ｭ玲ｪ｢鬩励�
- frontend/src/pages/TestRunner.jsx: 蝨ｨ貂ｬ隧ｦ譯井ｾ狗ｷｨ霈ｯ蜊譁ｰ蠅槭碁�先悄譁�ｭ怜�螳ｹ縲肴ｬ�ｽ阪�
### Changed
- backend/endpoints/upload.py: 蟆� GitHub 蝨也援荳雁さ蜿�丙逶ｴ謗･謾ｹ轤ｺ隶蜿也腸蠅�ｮ頑丙 (GITHUB_TOKEN, GITHUB_REPO, GITHUB_BRANCH, GITHUB_PATH)縲�
- frontend/src/pages/AdminPage.jsx: 遘ｻ髯､ GitHub 蝨也援荳雁さ逧� UI 險ｭ螳壼項蝪願�迢諷九�

## [2026-06-04] - 邉ｻ邨ｱ貂ｬ隧ｦ Timeout 菫ｮ豁｣
### Changed
- `frontend/src/pages/TestRunner.jsx`: 蟆�千ｭ�ｸｬ隧ｦ蝓ｷ陦檎噪 API timeout 蠕� 30 遘呈署鬮倩� 90 遘抵ｼ碁∩蜈肴ｶ牙所險域凾蝎ｨ謌夜聞譎る俣陌慕炊逧�ｸｬ隧ｦ譯井ｾ具ｼ亥ｦ� `timer貂ｬ隧ｦ`�牙屏蠕檎ｫｯ Socket 騾｣邱� + 讖溷勣莠ｺ陌慕炊 + 雉�侭蠎ｫ霈ｪ隧｢逧�ｸｽ譎る俣雜�℃蜑咲ｫｯ timeout 閠瑚ｪ､蝣ｱ螟ｱ謨励�

## [Unreleased] - 2026-06-08
### 譁ｰ蠅�
- 蟆�ｶｲ鬆∫剰ｦｽ蝎ｨ蛻��∝恂遉ｺ (favicon) 譖ｴ譁ｰ轤ｺ謖�ｮ夂噪閾ｪ險ょ恂遉ｺ縲�
- 譁ｼ蟾ｦ蛛ｴ蜉溯�蛻玲眠蠅槭檎ｶｲ霍ｯ閨ｲ驥城峭驕斐�(SocialRadar) 闊�窟I 豢槫ｯ溷勧逅��(AiInsight) 蜈ｩ蛟矩��擇縲�
- 鬆�擇逶ｮ蜑咲ぜ縲梧命蟾･荳ｭ縲咲朽諷具ｼ梧悴萓�ｦ丞潟螳梧�蠕悟ｰ�ｯｦ菴懷粥閭ｽ縲�
- 譖ｴ譁ｰ蠕檎ｫｯ雉�侭蠎ｫ逧� pages 闊� permission_settings (OAConfigs)�檎ぜ謇譛牙ｰ域｡亥刈蜈･騾吝�蛟区眠鬆�擇逧�ｬ企剞縲�
- 譁ｼ LIFF 蝠丞差邂｡逅���擇荳ｭ譁ｰ蠅槭御ｸ玖ｼ我ｽ懃ｭ皮ｵ先棡 (CSV)縲榊粥閭ｽ�碁城℃ `v_liff_questionnaire_results` 隕門恂逶ｴ謗･蛹ｯ蜃ｺ蜷�ｽｿ逕ｨ閠�噪菴懃ｭ皮ｴ骭��

## [2026-06-09] - 邯懷粋謨ｸ謫壽律譛溯ｨ育ｮ嶺ｿｮ豁｣
### Fixed
- backend/app.py: 菫ｮ豁｣蝨ｨ `/api/statistics/keywords` 遶ｯ鮟樔ｸｭ�檎文蜑咲ｫｯ蛯ｳ蜈･ `YYYY-MM-DD` 譬ｼ蠑冗噪邨先據譌･譛滓凾�梧悴豸ｵ闢句芦逡ｶ螟ｩ 23:59:59 逧�撫鬘後ら樟蟾ｲ閾ｪ蜍慕ぜ `end_time` 陬應ｸ� ` 23:59:59`縲�
- 譁ｼ `models.py` 荳ｭ蟆 `RichMenuMetadata` SQLAlchemy Model 謨ｴ鬮碑ｨｻ隗｣悟●豁｢菴ｿ逕ｨ蝟ｮ荳€髱懈雉侭陦ｨ縲
- **`richmenu.py` API 蜈ｨ髱｢驥肴ｧ**
  - 譁ｰ蠅 `get_t(base)` 蜃ｽ謨ｸ瑚ｲ雋ｬ隗｣譫 `g.current_app_name` 荳ｦ霑泌屓蟶ｶ譛 `appname` 蠕檎ｶｴ逧尸蠑戊辧蛹｣ｹ雉侭陦ｨ蜷咲ｨｱ悟酔譎りｧｸ逋ｼ `ensure_rds_tables` 閾ｪ蜍募ｻｺ陦ｨ縲
  - 蟆 `GET/POST /metadata` 闊 `DELETE /metadata/<id>` 荳牙€狗ｫｯ鮟橸ｼ悟ｾ SQLAlchemy ORM 蜈ｨ髱｢謾ｹ蟇ｫ轤ｺ蝓ｺ譁ｼ `psycopg2` 逧次逕 SQL 譟･隧｢瑚ｮ€蟇ｫ逶ｮ讓呎隼轤ｺ蜷 App 蟆亥ｱｬ逧ｾ檎ｶｴ雉侭陦ｨ縲
  - 菫ｮ豁｣ `parse_local_naive` 譎ょ項隗｣譫 Bug夊迚域悽菴ｿ逕ｨ `.replace('Z', '')` 邊玲垓陬∝譎ょ項悟ｰ手 UTC 譎る俣陲ｫ逡ｶ謌仙床轣｣譎る俣蟄伜碁€謌 8 蟆乗凾譎ょｷｮ縲よ眠迚域悽豁｣遒ｺ蟆 UTC 譎る俣霓画鋤轤ｺ蜿ｰ轣｣譎る俣TC+8牙ｾ悟莉･ naive datetime 蟄伜梧ｹ譛ｬ隗｣豎ｺ謗堤ｨ区凾髢灘￥蟾ｮ蝠城｡後€
- **`app.py` 閭梧勹謗堤ｨ倶ｻｻ蜍 `rich_menu_scheduler_processor` 驥肴ｧ**
  - 闊顔沿夐″豁ｷ謇€譛 `RichMenuMetadata` 邏€骭ｼ悟ｰ埼℃譛滄∈蝟ｮ逋ｼ騾∝蝓 `DELETE` 謖ｻ､悟ｰ手縲碁∈蝟ｮ A 驕取悄隗｣髯､縲咲噪蜷梧凾骭ｯ隱､貂勁縲碁∈蝟ｮ B 豁｣蝨ｨ豢ｻ蜍穂ｸｭ縲咲鬆占ｨｭ驕ｸ蝟ｮ育ｫｶ諷玖｡晉ｪ Bug峨€
  - 譁ｰ迚茨ｼ壻ｻ･ **OAConfig 轤ｺ蝟ｮ菴**騾蝉ｸ€陌慕炊悟ｰ肴ｯ丞€ App 蝓ｷ陦御ｻ･荳矩ｏ霈ｯ
    1. 譟･隧｢ `rich_menu_metadata:{appname}` 蜿門ｾ玲園譛 published 荳疲怏譎る俣險ｭ螳夂噪驕ｸ蝟ｮ縲
    2. 謇ｾ蜃ｺ縲梧㊨逕滓譜縲咲噪蜚ｯ荳 कहेंｸｮstart_time <= now_tw < end_time`会ｼ瑚凶譛牙､壼€狗ｬｦ蜷亥援蜿匁怙霑大福蜍慕噪start_time` 譛€螟ｧ閠ｼ峨€
    3. 蠕 LINE API 蜿門ｾ礼岼蜑榊ｯｦ髫帷噪鬆占ｨｭ驕ｸ蝟ｮ ID縲
    4. **髦ｲ遖ｦ諤ｧ豈泌ｰ**壽怏諛臥函謨磯∈蝟ｮ菴 LINE 鬆占ｨｭ ID 荳咲ｬｦ 竊 蜻ｼ蜿ｫ POST 險ｭ螳夲ｼ帷┌諛臥函謨磯∈蝟ｮ荳 LINE 鬆占ｨｭ ID 螻ｬ譁ｼ譛ｬ邉ｻ邨ｱ邂｡逅噪蟾ｲ遏･驕ｸ蝟ｮ 竊 謇榊他蜿ｫ DELETE 蜊ｸ霈会ｼ碁亟豁｢隱､蛻ｪ螟夜Κ驕ｸ蝟ｮ縲

## [2026-05-20] 螳｢謌ｶ荳ｭ蠢ｷｨ霈ｯ螳｢謌ｶ蝓ｺ譛ｬ雉侭蜉溯
- **蠕檎ｫｯ譁ｰ蠅槫ｮ｢謌ｶ邱ｨ霈ｯ API**壼惠 `backend/endpoints/customers.py` 荳ｭ譁ｰ蠅 `PUT /api/customers/<user_id>` 霍ｯ逕ｱ悟庄謗･謾ｶ `name`縲～phone`縲～email`御ｸｦ蛻ｩ逕ｨ螳牙 upsert 讖溷宛譖ｴ譁ｰ蛻ｰ `Private_var:{app_id}` 荳ｭ縲
- **蜑咲ｫｯ蟇ｦ菴懃ｷｨ霈ｯ謖蛾闊ｰ剰ｦ也ｪ**
  - 蟆ｮ｢謌ｶ蛻苓｡ｨ謫堺ｽ懈ｬｽ堺ｸｭ逧ｸ牙€矩ｻ樊峩螟夐∈鬆潔驤墓崛謠帷ぜ縲檎ｷｨ霈ｯ縲肴潔驤輔€
  - 譁ｰ蠅樒ｷｨ霈ｯ Modal 迢€諷具ｼ碁ｻ樊投縲檎ｷｨ霈ｯ縲榊ｾ悟ｽ亥蟆剰ｦ也ｪ暦ｼ悟｡ｫ蜈･隧ｲ螳｢謌ｶ逶ｮ蜑咲噪雉侭縲
  - 謠蝉ｾ帛錐遞ｱ縲∵焔讖溘€崕蟄蝉ｿ｡邂ｱ逧ｷｨ霈ｯ霈ｸ蜈･譯ｼ御ｻ･蜿翫€悟┫蟄倥€崎縲悟叙豸医€肴桃菴懶ｼ御ｸｦ蝨ｨ蜆ｲ蟄俶蜉溷ｾ瑚蜍墓峩譁ｰ蛻苓｡ｨ縲∵署遉ｺ謌仙粥險頑縲

## [2026-05-19] 邉ｻ邨ｱ逋ｻ蜈･鬮秘ｩ怜━蛹
- **逋ｻ蜈･遲牙ｾ虚逡ｫ闊亟隴ｷ**壼惠 `Login.jsx` 荳ｭ譁ｰ蠅樔ｺ `isLoggingIn` 迢€諷玖 `CircularProgress` 霈牙蜍慕吻縲ら文菴ｿ逕ｨ閠ｻ樊投 Google 逋ｻ蜈･荳ｦ騾ｲ蜈･鬩苓ｭ画ｵ∫ｨ区凾梧怎髫ｱ阯冗匳蜈･謖蛾荳ｦ鬘ｯ遉ｺ縲檎匳蜈･荳ｭ瑚ｫ狗ｨ榊€...縲咲謠千､ｺ蜍慕吻碁亟豁｢菴ｿ逕ｨ閠屏逡ｫ髱｢譛ｪ蜊ｳ譎りｷｳ霓芽€碁㍾隍ｻ樊投騾謌宣撼鬆先悄고ぜ縲
- **莉矩擇郢ｫ比ｸｭ譁惠蝨ｰ蛹**壼ｰ匳蜈･鬆擇逧恭譁署遉ｺ譁ｭ暦ｼ亥ｦ "Login", "Sign in with your Google account" 遲会ｼ牙髱鄙ｻ隴ｯ荳ｦ譖ｴ譁ｰ轤ｺ郢ｫ比ｸｭ譁ｼ御ｻ･隨ｦ蜷域紛鬮皮ｳｻ邨ｱ隱樒ｳｻ縲

## [2026-05-18] Flex 邱ｨ霈ｯ蝎ｨ闊恂譁∈蝟ｮ菫ｮ豁｣
- **蝨匁枚驕ｸ蝟ｮ髮吝ｿｫ蜿冶ｼ牙蜆ｪ蛹**夂ぜ莠ｧ｣豎ｺ蜷恂譁∈蝟ｮ蝨也援閾ｪ LINE 螳俶婿莨ｺ譛榊勣荳玖ｼ画･ｵ蜈ｶ邱ｩ諷｢逧撫鬘鯉ｼ悟ｯｦ菴應ｺ燕遶ｯ闊ｾ檎ｫｯ逧€碁尸險俶鬮泌ｿｫ蜿厄ｼouble Memory Caching峨€肴ｩ溷宛
  - **蜑咲ｫｯ蠢ｫ蜿**壼惠 `RichMenu.jsx` 讓｡邨蟒ｺ遶句蝓 `frontendImageCache`縲ゆｸ€譌ｦ蝨也援荳玖ｼ画蜉溷叉霓画鋤轤ｺ豌ｸ郤 Blob URL 荳ｦ莠井ｻ･蜆ｲ蟄假ｼ御惠菴ｿ逕ｨ閠謠幄ｦ門恂縲∵頗蟆区驥崎｣晉ｵｻｶ譎**迸ｬ髢楢ｼ牙 (0ms 蟒ｶ驕ｲ)**悟ｮ悟荳埼㍾隍髄蠕檎ｫｯ逋ｼ騾 HTTP 隲区ｱゅ€
  - **蠕檎ｫｯ蠢ｫ蜿**壼惠 `endpoints/richmenu.py` 蜈ｧ蟒ｺ遶句蝓 `_IMAGE_CACHE` 險俶鬮泌ｭ怜縲ら文隨ｬ荳€谺｡蜷 LINE 莨ｺ譛榊勣謌仙粥迯ｲ蜿門恂迚ｽ榊邨凾悟ｰ螳ｹ闊 mimetype 蠢ｫ蜿冶險俶鬮費ｼ御ｾ檎ｺ瑚ｫ区ｱら峩謗･逕ｱ蠢ｫ蜿門屓蛯ｳ御ｽｿ霈牙閠玲凾逕ｱ謨ｸ遘堤ｸｮ遏ｭ閾ｳ謨ｸ豈ｫ遘抵ｼ御ｸｦ閭ｽ蜷梧ｭ･譁ｼ蛻ｪ髯､驕ｸ蝟ｮ譎り蜍墓ｸ炊蠢ｫ蜿悶€
- **Flex 邱ｨ霈ｯ蝎ｨ遶ｶ諷玖蝗樊ｺｯ菫ｮ蠕ｩ**夊ｧ｣豎ｺ Flex 邱ｨ霈ｯ蝎ｨ蝨ｨ荳雁さ蝨也援譎ゑｼ瑚凶菴ｿ逕ｨ閠酔譎る€ｲ陦悟莉冶ｼｸ蜈･亥ｦよ遠蟄暦ｼ会ｼ梧怎蝨ｨ蝨也援荳雁さ螳梧荳ｦ逕｢逕 URL 蠕悟屓貅ｯollback我ｸｦ貂ｩｺ蜈亥燕謇灘ｭ苓荳雁さ邯ｲ蝮€逧ｫｶ諷句撫鬘後€る€城℃蠑募 `lastSavedJsonRef` 蠢ｫ蜿匁悽讖滓怙蠕悟┫蟄倡朽諷具ｼ悟ｮ檎ｾ朱仆譁ｷ辷ｶ蜈ｻｶ髱槫酔豁･迢€諷句屓豬∵園隗ｸ逋ｼ逧険隱､譛ｬ讖滄㍾險ｭ縲
- **蝨也援荳雁さ鬮秘ｩ苓ｦ冶ｦｺ蛹冶髦ｲ隴ｷ**壽名蝨也援荳雁さ譎ょｼ募 `isUploading` 迢€諷玖蠕ｮ蝙区雷霓牙虚逡ｫpinner会ｼ御ｸｦ遖∫畑邯ｲ蝮€谺ｽ崎荳雁さ謖蛾碁亟豁｢菴ｿ逕ｨ閠惠荳雁さ譛滄俣騾ｲ陦碁㍾隍ｻ樊投謌冶ｼｸ蜈･檎｢ｺ菫晉ｳｻ邨ｱ迢€諷倶ｸ€閾ｴ諤ｧ縲
- **Flex 邱ｨ霈ｯ蝎ｨ讓咏ｱ､蜷梧ｭ･菫ｮ豁｣**壻ｿｮ豁｣蝨ｨ鄒､逋ｼ險頑菴ｿ逕ｨ Flex 邱ｨ霈ｯ蝎ｨ譎ゑｼ梧ｨ呵ｨｻ蟾ｲ譛画ｨ咏ｱ､蝨ｨ蜆ｲ蟄伜ｾ碁㍾譁ｰ髢句福譎よｶ亥､ｱ逧撫鬘鯉ｼ井ｿｮ豁｣ `extractTags` 闊 `cleanPayload` 陌慕炊 LIFF URLs 邱ｨ遒ｼ逧ｏ霈ｯ峨€
- **Flex 邱ｨ霈ｯ蝎ｨ蝨也援鬆占ｦｽ**壻ｿｮ豁｣蝨也援鬆占ｦｽ螟ｱ謨怜撫鬘鯉ｼ悟ｰｽ比ｽ榊恂迚峩謠帷ぜ謠蝉ｾ `.png` 蜑ｯ讙泌錐荳皮┌豺ｷ蜥悟螳ｹ髦ｻ謫狗噪 `dummyimage.com`縲
- **蝨匁枚驕ｸ蝟ｮ霈牙蜆ｪ蛹**壽眠蠅樣擇蜈ｨ蝓溯ｼ牙蜍慕吻 (`LoadingSpinner`)碁∩蜈崎ｼ牙譎ら吻髱｢蜊｡鬆薙€
- **蝨匁枚驕ｸ蝟ｮ蜿肴㊨蜆ｪ蛹**夊ｪｿ謨ｴ `handleEditMenu` 逧撼蜷梧ｭ･陌慕炊驍剰ｼｯ碁ｻ樊投縲梧衍逵九€榊ｾ悟庄迸ｬ髢灘謠幄ｦ門恂御榊陲ｫ蝨也援荳玖ｼ蛾仆蝪槭€
- **蝨匁枚驕ｸ蝟ｮ蟠ｩ貎ｰ菫ｮ蠕ｩ**壻ｿｮ蠕ｩ鮟樊投縲梧眠蠅樣∈蝟ｮ縲肴凾悟屏譛ｪ貂ｩｺ蜈亥燕驕ｸ謫ｹ句項蝪 (`selectedAreaIndex`) 蟆手逧ｶｲ鬆∝ｴｩ貎ｰ縲
- **蝨匁枚驕ｸ蝟ｮ隗ｸ遒ｰ遽恪險ｭ螳**夂ぜ蝨匁枚驕ｸ蝟ｮ邱ｨ霈ｯ鬆擇陬憺ｽ X 蠎ｧ讓吶€〆 蠎ｧ讓吶€∝ｯｬ蠎ｦ闊ｫ伜ｺｦ逧峩謗･霈ｸ蜈･譯ｼ梧婿萓ｿ邊ｾ遒ｺ險ｭ螳夊ｧｸ遒ｰ遽恪縲
- **邯ｲ遶呎ｨ咎｡梧峩譁ｰ**壼ｰ `index.html` 荳ｭ逧 `<title>` 蠕 `frontend` 譖ｴ謾ｹ轤ｺ `superpages`縲
- **蝨匁枚驕ｸ蝟ｮ霈牙蜍慕吻蜆ｪ蛹**壼ｰ次譛ｬ隕搭謨ｴ蛟玖椶蟷慕噪霈牙蜍慕吻邵ｮ蟆冗ｯ恪閾ｳ驕ｸ蝟ｮ蛻苓｡ｨ蜊€蝓滂ｼ瑚ｮ謎ｽｿ逕ｨ閠惠雉侭霈牙譎ゆｻ榊庄謫堺ｽ憺るΚ蟆手ｦｽ蛻苓蟶ｳ陌溷謠帙€
- **蝨匁枚驕ｸ蝟ｮ蜊€蝪頑許諡牙粥閭ｽ**壽眠蠅樊許譖ｳ闊ｸｮ謾ｾ謾ｯ謠ｴ御ｽｿ逕ｨ閠樟蝨ｨ蜿ｯ莉･逶ｴ謗･蝨ｨ邱ｨ霈ｯ蜊€蝪贋ｸ頑許諡臥ｧｻ蜍穂ｽ咲ｽｮ梧騾城℃蜿ｳ荳玖ｧ堤噪謗ｧ蛻ｶ鮟樊許諡芽ｪｿ謨ｴ蟇ｬ鬮假ｼ檎┌髴€蜒騾城℃霈ｸ蜈･譯ｿｮ謾ｹ縲
- **蝨匁枚驕ｸ蝟ｮ騾｣邨先ｨ咏ｱ､謾ｯ謠ｴ**壼惠蝨匁枚驕ｸ蝟ｮ逧€碁幕蝠滄€｣邨(URI)縲榊虚菴應ｸｭ蜉蜈･讓咏ｱ､驕ｸ謫粥閭ｽ縲ょ惠蜷梧ｭ･閾ｳ LINE API 譎ゑｼ檎ｳｻ邨ｱ譛蜍墓胴蜿 OA 險ｭ螳夂噪 App Name 荳ｦ蟆ｶｲ蝮€霓画鋤轤ｺ髯ｸｶ讓咏ｱ､逧 LIFF 霍ｳ霓蛾€｣邨 (`https://liff.line.me/...`)悟ｯｦ迴ｾ蝨匁枚驕ｸ蝟ｮ鮟樊投霑ｽ雹､縲
- **髣憺嵯蟄怜屓隕 (豕募援陦ｨ) 莉矩擇蜈ｨ髱｢鄙ｻ譁ｰ**壼ｰｷ･遞句ｰ主髄逧€梧ｳ募援陦ｨ險ｭ險医€榊髱｢驥肴眠險ｭ險育ぜ髱｢蜷題｡碁換闊驕倶ｺｺ蜩｡逧 CRM 鬚ｨ譬ｼ縲碁梨骰ｵ蟄怜屓隕€榊粥閭ｽ縲ょｼ募蜈ｩ螻､蠑剰ｳｨ頑楔讒 (蛻苓｡ｨ轢剰ｦｽ闊粍鬆∫ｷｨ霈ｯ)碁坡阯丞ｺ募ｱ､謚€陦灘錐隧 (螯ゆｻｻ蜍 ID縲＿_bank縲∬ｦ丞援隱樊ｳ慕ｭ)御ｸｦ蟆ｰ｡譏捺ｨ｡蠑冗ｰ｡蛹也ぜ蜒剞邂｡逅ｸ蠢ｧｸ逋ｼ隕丞援悟､ｧ蟷剄菴惹ｽｿ逕ｨ閠桃菴憺摩讙ｻ縲
- **鄒､逋ｼ險頑鬆占ｦｽ蜆ｪ蛹**壻ｿｮ謾ｹ鄒､逋ｼ險頑蛻苓｡ｨ荳ｭ逧€瑚ｨ頑蜈ｧ螳ｹ鬆占ｦｽ縲榊項蝪奇ｼ檎ぜ髦ｲ豁｢驕朱聞逧枚蟄苓ｨ頑遐ｴ螢樒沿髱｢邨先ｧ具ｼ檎樟蝨ｨ蜒怎邨ｱ荳€鬘ｯ遉ｺ險頑鬘槫梛 (萓句ｦゑｼ壽枚蟄苓ｨ頑縲∝恂迚ｨ頑縲∝恂譁ｨ頑)縲
- **鄒､逋ｼ險頑隶€蜿冶譁ｰ蠅樊譜閭ｽ螟ｧ蟷署蜊**
  - **雉侭蠎ｫ邏｢蠑募━蛹**壼惠蠕檎ｫｯ螟壼ｰ域｡郁ｳ侭蠎ｫ逧 `history:{app_id}` 荳雁ｻｺ遶 `(user_id, category, timestamp DESC)` 闊 `(user_id, timestamp DESC)` 邏｢蠑包ｼ帛惠 `Private_var:{app_id}` 荳雁ｻｺ遶 `(name)` 闊 `(user_id, name)` 邏｢蠑包ｼ帛惠 `QA_bank:{app_id}` 荳雁ｻｺ遶 `(tag)` 邏｢蠑輔€る€吝ｰ次譛ｬ O(N * H) 隍屆蠎ｦ逧€檎ｯｩ驕ｸ豢ｻ霄榊･ｽ蜿玖蜊ｳ譎/謗堤ｨ句ｻ｣謦ｭ蜿礼慇縲堺ｹ区ｸ蠢衍隧/**',
  - **遘ｻ髯､蜀鈴､倩ｳ侭蠎ｫ騾｣邱**夐㍾讒 `/api/broadcast/` (GET) 蟒｣謦ｭ蛻苓｡ｨ迢€諷区ｸ蟆 (Status Reconciliation) 遞句ｼ擾ｼ檎ｧｻ髯､驕守ｨ倶ｸｭ譛ｪ菴ｿ逕ｨ菴ｫ伜ｺｦ閠玲凾逧 `conn_oa` 霈泌勧雉侭蠎ｫ騾｣邱壼ｻｺ遶句虚菴懶ｼ碁｡ｯ闡礼ｸｮ遏ｭ莠ｻ｣謦ｭ蛻苓｡ｨ逧 API 蝗槫さ譎る俣縲
  - **鄒､逋ｼ逋ｼ騾撼蜷梧ｭ･闊朽諷句叉譎ょ屓鬣句━蛹**夐㍾讒句燕遶ｯ逋ｼ騾∫ｾ､逋ｼ險頑逧朽諷玖ｽ画鋤闊擇霍ｳ霓蛾ｏ霈ｯ縲
    1. 逡ｶ菴ｿ逕ｨ閠ｻ樊投縲悟┫蟄倅ｸｦ逋ｼ騾√€榊ｾ鯉ｼ檎ｫ句叉蟆迢€諷句ｭ倡ぜ `sending` (逋ｼ騾∽ｸｭ)御ｽｿ蜈ｶ蜊ｳ萓ｿ蝨ｨ閭梧勹蝓ｷ陦御ｸｭ荵溯遶句綾蝨ｨ蛻苓｡ｨ陲ｫ逵句芦縲
    2. 逋ｼ騾∵欠莉､ `/execute` 謾ｹ轤ｺ髱槫酔豁･閭梧勹蝓ｷ陦鯉ｼ御ｸ**蠕ｹ蠎慕ｧｻ髯､蜈ｨ陞｢蟷募濠騾乗驕ｮ鄂ｩ (Overlay) 隕搭螻､**碁ｻ樊投蠕碁擇譛**遘定ｷｳ霓**蝗樒ｾ､逋ｼ蛻苓｡ｨ檎ｵｦ莠井ｽｿ逕ｨ閠怙霈暮	､｣､縲∵ｵ∵圓逧ｫ秘ｩ励€
    3. 辟｡隲匁怙蠕梧弍縲檎ｫ句叉逋ｼ騾√€阪€√€檎｢ｺ隱埼千ｴ賜遞九€埼ｄ譏ｯ縲御ｸｭ騾泌┫蟄倩拷遞ｿ縲搾ｼ檎ｳｻ邨ｱ逧怎**閾ｪ蜍募ｷｳ霓牙屓鄒､逋ｼ險頑蛻苓｡ｨ御ｸｦ驥崎ｨｭ蛻∬縲悟驛ｨ蟒｣謦ｭ (All)縲榊鬆**檎｢ｺ菫晄眠逋ｼ襍ｷ謌匁眠蠅槫芦荳€蜊顔噪莉ｻ蜍 100% 迸ｬ髢灘争迴ｾ蝨ｨ貂粍荳ｭ縲
    4. **謖蛾蜈ｧ蠏悟ｾｮ蝙玖ｼ牙蜍慕吻 (Button Micro-Interactions)**夂ぜ謇€譛峨€悟┫蟄倩拷遞ｿ縲崎縲檎匸騾/謗堤ｨ九€肴潔驤募蠏悟ｾｮ蝙 `CircularProgress` 譌玖ｽ芽ｼ牙蜍慕吻悟惠鮟樊投蠕梧潔驤墓怎隶顔ぜ縲悟┫蟄倅ｸｭ...縲/縲瑚剳逅ｸｭ...縲堺ｸｦ鬘ｯ遉ｺ譌玖ｽ臥音謨茨ｼ梧署萓帷ｲｾ邱ｻ逧€ｲ蠎ｦ蝗樣･具ｼ梧ｾｹ蠎暮∩蜈堺ｽｿ逕ｨ閠ｪ､莉･轤ｺ逡ｶ讖溘€
    5. **辟｡諢滓匱諷ｧ蜊ｳ譎りｼｪ隧｢ (Zero-Resource Live Polling)**壼惠蜑咲ｫｯ蜉蜈･縲檎匸騾∽ｸｭ縲咲朽諷句貂ｬ縲**蜒文**蛻苓｡ｨ荳ｭ蟄伜惠迢€諷狗ぜ縲檎匸騾∽ｸｭ...縲咲ｻｻ蜍呎凾梧燕譛福逕ｨ豈 3 遘剃ｸ€谺｡逧･ｵ霈暮	､｣蠕檎ｫｯ迢€諷玖ｼｪ隧｢御ｸ€譌ｦ迢€諷句驛ｨ隶顔ぜ縲悟ｷｲ逋ｼ騾√€搾ｼ瑚ｼｪ隧｢譛**閾ｪ蜍募ｮ悟髣憺哩**縲る€咎蜷井ｺ `fetchIdRef` 隲区ｱらｫｶ諷句ｮ郁｡幢ｼ御ｿ晞囿莠ｮ悟蜊ｳ譎ゆｸ皮┌螟夐､倬幕驫ｷ逧朽諷区峩譁ｰ悟ｾｹ蠎戊ｧ｣豎ｺ雉侭蠎ｫ蟾ｲ謾ｹ菴ｶｲ鬆∝ｾ井ｹ燕隶顔噪蝠城｡後€
    6. 鄒､逋ｼ蜊｡迚朽諷区ｨ咏ｱ､譛ｬ蝨ｰ蛹匁隼轤ｺ郢ｫ比ｸｭ譁ｼ磯｡ｯ遉ｺ壼ｷｲ逋ｼ騾√€∫匸騾∽ｸｭ...縲∝ｷｲ謗堤ｨ九€∬拷遞ｿ会ｼ梧署萓帶･ｵ閾ｴ鬆圓荳泌ｮ悟蜈咲ｭ牙ｾ噪 CRM 陦碁換鬮秘ｩ励€

## [2026-05-18] 菫ｮ豁｣逋ｻ蜈･髴€隕∝谺｡逧撼蜷梧ｭ･霍ｯ逕ｱ霓牙髄蝠城｡
- **遘ｻ髯､貂炊**:
  - 遘ｻ髯､荳榊菴ｿ逕ｨ逧 `web-dashboard` 雉侭螟ｾ (蜴溷逕ｨ菴懃匳蜈･邉ｻ邨ｱ逧純閠)縲
- **蜑咲ｫｯ迢€諷玖霍ｯ逕ｱ驍剰ｼｯ菫ｮ豁｣ (Authentication Flow Fix)**:
  - 菫ｮ豁｣ `AuthContext.jsx` 荳ｭ `fetchMyOAs` 譛ｪ陲ｫ `await` 逧撼蜷梧ｭ･蝠城｡後€る€呵ｧ｣豎ｺ莠ｽｿ逕ｨ閠蜉滄€城℃ Google 逋ｻ蜈･蠕鯉ｼ悟屏諛臥畑遞句ｼ丞ｰ壽悴蜿門ｾ怜ｰ域｡ (OA) 蛻苓｡ｨ瑚€悟惠霍ｳ霓ག་芦 Dashboard 譎ょ処陲ｫ `App.jsx` 骭ｯ隱､蟆主髄蝗 `/login` 逧撫鬘後€
  - 菫ｮ豁｣ `App.jsx` 逧ｷｯ逕ｱ驍剰ｼｯ夂文蟾ｲ逋ｻ蜈･ (`isAuthenticated=true`) 菴ｰ域｡亥陦ｨ轤ｺ遨ｺ譎ゑｼ御ｸ榊蟆ｽｿ逕ｨ閠㍾譁ｰ蟆主髄蝗樒匳蜈･鬆擇騾謌千┌髯占ｿｴ蝨茨ｼ瑚€梧弍鬘ｯ遉ｺ縲梧ｲ呈怏蜿ｯ逕ｨ逧ｰ域｡域谺企剞瑚ｫ玖郢ｫ邂｡逅藤縲ゅ€咲謠千､ｺ逡ｫ髱｢縲

## [2026-05-12] 雉侭蠎ｫ騾｣邱夂ｩｩ螳壽€ｧ闊譜閭ｽ蜆ｪ蛹
- **雉侭蠎ｫ騾｣邱壽ｱ (Connection Pooling) 蜆ｪ蛹**:
  - 蟇ｦ菴憺寔荳ｭ蠑 ThreadedConnectionPool 邂｡逅ｼ梧崷蟷ｳ菴手ｳ侭蠎ｫ髢句福闊梨髢蛾€｣邱夂噪髢矩換縲
  - 髯仙宛蝟ｮ荳€蟷ｳ蜿ｰ (OA) 譛€螟ｧ騾｣邱壽丙轤ｺ 10檎ｸｽ RDS 騾｣邱壽丙逕ｱ 50 隱ｿ髯崎 20檎∩蜈崎ｶ℃ AWS RDS 蟇ｦ鬮秘剞蛻ｶ縲
  - 遘ｻ髯､縲碁｣邱壼､ｱ謨怜ｾ梧隼逕ｨ逶ｴ謗･騾｣邱壹€咲蜊ｱ髫ｪ讖溷宛梧隼轤ｺ諡句蜿句埋骭ｯ隱､碁亟豁｢雉侭蠎ｫ髮ｪ蟠ｩ縲
- **RDS 陦ｨ譬ｼ讙｢譟･蠢ｫ蜿匁ｩ溷宛**:
  - 蟇ｦ菴 `_ENSURED_TABLES` 蜈ｨ蝓溷ｿｫ蜿厄ｼ碁∩蜈肴ｯ丞€ API 隲区ｱる㍾隍衍隧｢ `information_schema.tables`縲
- **雉侭蠎ｫ遨ｩ螳壽€ｧ闊€｣邱夂ｮ｡逅**:
  - 蟒ｺ遶 `backend/db_utils.py` 髮ｸｭ邂｡逅ｳ侭蠎ｫ騾｣邱壽ｱ瑚ｧ｣豎ｺ讓｡邨俣逧ｾｪ迺ｰ蠑慕畑 (Circular Import) 蝠城｡後€
  - 蜈ｨ髱｢遘ｻ髯､蜷 Blueprint 荳ｭ逧ｧ∵怏 `get_db_connection` 蟇ｦ菴懶ｼ檎ｵｱ荳€菴ｿ逕ｨ騾｣邱壽ｱ邂｡逅€
  - 蠑ｷ蛻ｶ€譛芽ｳ侭蠎ｫ謫堺ｽ憺€ｲ蜈･ `try...finally` 蜊€蝪奇ｼ檎｢ｺ菫晞€｣邱壼惠莉ｻ菴墓ュ豕∽ｸ具ｼ亥桁諡ｬ萓句､也匸逕滓凾蛾閭ｽ豁｣遒ｺ豁ｸ驍豎荳ｭ梧撩邨暮€｣邱壼､匁ｴｩ (Connection Leak)縲
  - 險ｭ螳 RDS 騾｣邱壽ｱ荳企剞轤ｺ 2悟推遘滓宛 (OA) 騾｣邱壽ｱ荳企剞轤ｺ 2御ｸｦ邵ｮ貂 SQLAlchemy 豎螟ｧ蟆上€よｭ､隱ｿ謨ｴ菫る蟆 Heroku Postgres 20 蛟矩€｣邱夂騒遑ｬ鬮秘剞蛻ｶ騾ｲ陦悟━蛹厄ｼ御ｻ･遒ｺ菫晁蜈ｶ莉 14 蛟句莠ｫ蟆域｡亥柱蟷ｳ蜈ｱ蟄假ｼ碁亟豁｢ Superpages 菴皮畑驕主､夊ｳｺ仙ｰ手邉ｻ邨ｱ蟠ｩ貎ｰ縲
- **菴ｿ逕ｨ閠ｫ秘ｩ怜━蛹**:
  - 蟆橿陦捺€ｧ逧€瑚ｳ侭蠎ｫ騾｣邱夐℃螟壹€肴縲訓ool is full縲榊ｱ骭ｯ險頑譖ｴ謾ｹ轤ｺ譖ｴ騾壻ｿ礼噪縲檎ｳｻ邨ｱ郢∝ｿ呻ｼ瑚ｫ狗ｨ榊ｾ悟隧ｦ縲搾ｼ梧署蜊撼謚€陦謎ｺｺ蜩｡逧務隶€鬮秘ｩ励€
- **蜉溯遘ｻ髯､**:
  - 遘ｻ髯､縲梧歓迯守ｮ｡逅€埼擇闊嶌髣懷粥閭ｽ悟桁蜷ｫ蜑咲ｫｯ `PrizeStatus.jsx` 鬆擇縲∬ｷｯ逕ｱ險ｭ螳壼所蠕檎ｫｯ閾ｪ蜍募蟋句喧雉侭縲

## [2026-05-08] 閾ｪ蜍墓羅遞区賜遞句━蛹冶 UX 謠仙合
- **謗堤ｨ矩俣髫疲髪謠ｴ蟷ｴ闊怦**:
  - 蝨ｨ譁ｰ蠅樊邱ｨ霈ｯ閾ｪ蜍墓羅遞区賜遞区凾碁俣髫疲凾髢楢ｨｭ螳壽眠蠅槭€悟ｹｴ縲崎縲梧怦縲崎ｼｸ蜈･鬆ｼ井ｻ･ 1 蟷ｴ = 365 螟ｩ, 1 譛 = 30 螟ｩ險育ｮ暦ｼ会ｼ梧署萓帶峩髟ｷ譛溽噪謗ｨ謦ｭ隕丞潟閭ｽ蜉帙€
- **邱ｨ霈ｯ謗堤ｨ UX 蜆ｪ蛹**:
  - 蝨ｨ邱ｨ霈ｯ閾ｪ蜍墓羅遞区賜遞区凾梧潔荳狗｢ｺ隱榊ｾ梧怎鬘ｯ遉ｺ縲悟┫蟄倅ｸｭ...縲崎ｼ牙迢€諷具ｼ御ｸｦ骼門ｮ壽桃菴懈潔驤穂ｻ･髦ｲ豁｢驥崎､署莠､縲
- **鬆占ｦｽ譌･譛滄｡ｯ遉ｺ蜆ｪ蛹**:
  - 閾ｪ蜍墓羅遞矩占ｦｽ荳ｭ逧占ｨ育匸騾∵凾髢鍋樟蝨ｨ蛹性縲悟ｹｴ莉ｽ縲埼｡ｯ遉ｺ梧婿萓ｿ譟･逵矩聞譛滓賜遞九€

## [2026-05-08] Standardizing Flex Redirect Architecture
- **Flex Message Editor Refactor**:
  - Implemented dynamic `app_name` and `oaId` injection for all generated outbound links.
  - Standardized LIFF-based redirection for links with tag assignment.
  - Unified all redirection logic to route through the centralized `/api/redirect` endpoint.
  - Removed legacy `<%m.user_id%>` placeholders to leverage LIFF-native userId retrieval.

## [2026-04-30]
### Added
- **豕募援陦ｨ莉ｻ蜍吝喧€陦ｨ譚ｿ**: 轤ｺ縲梧ｳ募援陦ｨ險ｭ險医€咲邁｡譏捺ｨ｡蠑丞ｯｦ菴懷譁ｰ逧ｻｻ蜍吝今迚 UI梧髪謠ｴ譌･譛溷項髢薙€∵ｯ乗律譎よｮｵ闊ｨ咏ｱ､閾ｪ蜍募喧險ｭ螳壹€
- **蝨匁枚驕ｸ蝟ｮ LIFF 讓咏ｱ､霑ｽ雹､**: 謾ｯ謠ｴ蝨ｨ蝨匁枚驕ｸ蝟ｮ逧€｣邨仙虚菴應ｸｭ逶ｴ謗･險ｭ螳壽ｨ咏ｱ､檎ｳｻ邨ｱ閾ｪ蜍慕函謌 LIFF 莉｣逅€｣邨舌€
- 蜷梧ｭ･ `deploy-heroku` 蛻髪荳顔噪蜍墓迺ｰ蠅ｮ頑丙譫ｶ讒句屓 `main` 蛻髪縲
- 譁ｼ `docker-compose.yml` 蠑募 `.env` 隶頑丙謗幄ｼ会ｼ有機悽蝨ｰ Docker 迺ｰ蠅庄螳檎ｾ主ｰ肴磁髮ｲ遶ｯ譫ｶ讒玖€御ｸ堺ｾ晁ｳｴ遑ｬ邱ｨ遒ｼ縲
- 譁ｰ蠅 `example.env` 謠蝉ｾ帶悽蝨ｰ驛ｨ鄂ｲ闊ｮ頑丙險ｭ螳夂ｯ悽縲
- 蟆 `.env` 蛻怜 `.gitignore` 莉･髦ｲ豁｢謨乗─雉ｨ雁､匁ｴｩ縲

### Changed
- **蝨匁枚驕ｸ蝟ｮ莉矩擇蜆ｪ蛹**: 遘ｻ髯､ Postback 蜍穂ｽ憺｡槫梛御ｸｦ蟆€瑚ｷｳ霓臥ｶｲ鬆√€肴峩蜷咲ぜ縲碁幕蝠滄€｣邨舌€堺ｻ･隨ｦ蜷井ｽｿ逕ｨ閠ｿ呈縲
- **豕募援陦ｨ邁｡譏捺ｨ｡蠑城㍾讒**: 蟆次譛ｬ逧｡ｨ譬ｼ隕門恂謾ｹ轤ｺ蜊｡迚ｼ丈ｻｻ蜍咏ｮ｡逅ｼ梧署蜊撼謚€陦謎ｺｺ蜩｡逧ｷｨ霈ｯ謨育紫縲

## [2026-01-29]

### Changed - UI/UX Improvements
- **蟆域｡郁謗堤ｨ狗 ওঠ (Project & Schedule Management)**:
    - **蟆手ｦｽ蜆ｪ蛹**: 鮟樊投蟆域｡亥陦ｨ荳ｭ逧ｰ域｡亥錐遞ｱ蜿ｯ逶ｴ謗･霍ｳ霓芽謗堤ｨ矩擇荳ｦ閾ｪ蜍暮℃豼ｾ隧ｲ蟆域｡医€
    - **謗堤ｨ句陦ｨ**: 譁ｰ蠅樊賜遞狗ｸｽ謨ｸ邨ｱ險磯｡ｯ遉ｺ縲
    - **霈ｸ蜈･莉矩擇隱ｿ謨ｴ**: 
        - 菫ｮ豁｣荳ｦ蜉螟ｧ縲碁俣髫疲凾髢薙€崎ｼｸ蜈･譯ｯｬ蠎ｦ檎｢ｺ菫晄丙蛟ｼ貂匆蜿ｯ隕具ｼ亥桁蜷ｫ譁ｰ蠅櫁邱ｨ霈ｯ讓｡蠑擾ｼ峨€
        - 菫ｮ豁｣縲悟髏倥€咲┌豕戊ｪｿ謨ｴ逧撫鬘後€
        - 蜉螟ｧ縲悟┫蟄/蜿匁ｶ医€肴潔驤募ｯｬ蠎ｦ莉･蛻ｩ蜆樊投縲
    - **隕冶ｦｺ邁｡蛹**: 
        - 髫ｱ阯剰｡ｨ譬ｼ荳ｭ逧 Database ID 谺ｽ阪€
        - 髫ｱ阯 Rich Message 逧 `QA|` 蜑咲ｶｴ讓咏ｱ､御ｸｦ遘ｻ髯､邱ｨ霈ｯ蝎ｨ荳ｭ逧橿陦鍋畑隱 (`QA_bank`)縲
    - **Bug Fix**: 
        - 菫ｮ豁｣縲梧眠蠅樊賜遞九€肴凾碁俣髫疲凾髢捺ｬｽ榊屏蟇ｬ蠎ｦ荳崎ｶｳ蟆手辟ｸ豕墓ｭ｣蟶ｸ鬘ｯ遉ｺ闊ｼｸ蜈･逧撫鬘後€
        - 菫ｮ豁｣蟆域｡亥錐遞ｱ蜿ｯ轤ｺ遨ｺ逧険隱､梧眠蠅槫ｿ｡ｫ鬩苓ｭ峨€
        - 菫ｮ豁｣譁ｰ蠅樊賜遞区凾檎峩謗･霈ｸ蜈･逧枚蟄苓ｨ頑譛ｪ閭ｽ豁｣遒ｺ蛯ｳ驕櫁騾ｲ髫守ｷｨ霈ｯ蝎ｨ逧撫鬘後€
        - **險頑譬ｼ蠑冗ｵｱ荳€**: 蝨ｨ縲梧眠蠅/邱ｨ霈ｯ謗堤ｨ九€肴凾瑚凶逶ｴ謗･霈ｸ蜈･邏疲枚蟄苓ｨ頑檎ｳｻ邨ｱ譛名蜆ｲ蟄俶凾閾ｪ蜍募ｰ霓画鋤轤ｺ Rich Message (QA Bank 鬆岼)御ｸｦ逕｢逕溷ｰ肴㊨讓咏ｱ､ (`QA|cron_{蜊ｳ譎D}`)檎｢ｺ菫晁ｨ頑譬ｼ蠑冗噪荳€閾ｴ諤ｧ縲

## [2026-01-27]

### Changed
- **謗堤ｨ玖ｨｭ螳 (Schedule Settings)**:
    - **UI 謾ｹ濶ｯ**: 蝨ｨ譁ｰ蠅櫁邱ｨ霈ｯ謗堤ｨ区凾後€碁俣髫疲凾髢薙€肴ｬｽ咲罰蜴滓悽逧粍荳€霈ｸ蜈･譯隼轤ｺ縲悟､ｩ縲阪€√€梧凾縲阪€√€悟縲堺ｸ牙€狗昏遶狗噪謨ｴ謨ｸ霈ｸ蜈･譯€
    - **鬘ｯ遉ｺ蜆ｪ蛹**: 謗堤ｨ句陦ｨ荳ｭ逧俣髫疲凾髢馴｡ｯ遉ｺ譬ｼ蠑乗隼轤ｺ "X螟ｩ Y蟆乗凾 Z蛻"縲
    - 豁､隶頑峩菫晄戟蠕檎ｫｯ雉侭譬ｼ蠑 (Total Hours) 荳崎ｮ奇ｼ悟ュ蝨ｨ蜑咲ｫｯ騾ｲ髫瑚ｽ画鋤檎｢ｺ菫晁闊頑怏雉侭逧嶌螳ｹ諤ｧ縲

## [2026-01-23]

### Changed
- **蟆域｡郁謗堤ｨ狗ｮ｡逅 (Projects)**:
    - **迢€諷矩ｏ霈ｯ譖ｴ譁ｰ**: 蟆域｡育朽諷狗ｴｰ蛻ぜ 邱ｨ霈ｯ荳ｭ縲∝ｷｲ謗堤ｨ九€€ｲ陦御ｸｭ縲∝ｷｲ證ｫ蛛懊€∝ｷｲ螳梧縲∝ｷｲ邨よｭ｢御ｸｦ逕ｱ蠕檎ｫｯ萓晄答譎る俣闊福逕ｨ迢€諷玖蜍戊ｨ育ｮ励€
    - **譁ｰ蠅樣肩鮟櫁ｨｭ螳 (Anchor Setting)**: 謾ｯ謠ｴ縲檎ｫ句叉隗ｸ逋ｼ縲崎縲梧ｯ城€ｱ迚ｹ螳壽凾髢 (螯る€ｱ蜈ｭ 18:00)縲崎ｧｸ逋ｼ縲
    - **譁ｰ蠅樔ｼ醍悛譎る俣 (Dormancy Time)**: 蜿ｯ險ｭ螳壽ｯ乗律荳咲匸騾∬ｨ頑逧凾谿ｵ (螯 23:00~08:00)縲
    - **雉侭蠎ｫ隶頑峩**: `projects` 雉侭陦ｨ譁ｰ蠅 `anchor_config` 闊 `dormancy_config` 谺ｽ (JSONB)縲


## [2026-01-07]

### Added
- 蟒ｺ遶 `docs` 雉侭螟ｾ荳ｦ蟆 `ARCHITECTURE.md` 遘ｻ蜈･縲
- 蟒ｺ遶 `CHANGELOG.md` 逕ｨ譁ｼ邏€骭ｰ域｡郁ｮ頑峩縲
- **蟆域｡亥純闊畑謌ｶ**:
    - 蠕檎ｫｯ譁ｰ蠅 `/api/projects/<id>/users` 謗･蜿｣悟ｾ `cron_table` 蜿門ｾ怜純闊畑謌ｶ縲
    - 蜑咲ｫｯ `Projects.jsx` 譁ｰ蠅槭€悟純闊畑謌ｶ縲榊鬆ｼ悟庄譟･逵句推蟆域｡育噪菴ｿ逕ｨ閠€
    - 譁ｰ蠅槭€梧焔蜍募刈蜈･逕ｨ謌ｶ縲肴潔驤包ｼ]}/${
    - 蟻ｸ逋ｼ `iup|{project_id}` 謖ｻ､縲
- **螳壽凾隗ｸ逋ｼ莠倶ｻｶ**:
    - 雉侭蠎ｫ譁ｰ蠅 `scheduled_events` 雉侭陦ｨ域髪謠ｴ `interval_hours` 闊 `last_executed_at`峨€
    - 蠕檎ｫｯ蟇ｦ菴懆レ譎ｯ蝓ｷ陦檎ｷ抵ｼ梧ｹ謫夊ｨｭ螳壻ｹ圭€碁囈螟壻ｹｧｸ逋ｼ荳€谺｡ (蟆乗凾)縲崎蜍戊ｨ育ｮ嶺ｸｦ蝓ｷ陦後€
    - 蜑咲ｫｯ譁ｰ蠅槭€悟ｮ壽凾隗ｸ逋ｼ縲埼擇梧髪謠ｴ險ｭ螳夐俣髫疲凾髢楢譟･逵区怙蠕悟濤陦檎ｴ€骭€
- **迯主刀譟･隧｢鬆擇**:
    - 蠕檎ｫｯ譁ｰ蠅 `/api/tickets` 謗･蜿｣悟ｾ `ticket_table` 蜿門ｾ礼克蜩∽ｸｭ迯守朽豕√€
    - 蜑咲ｫｯ譁ｰ蠅 `PrizeStatus.jsx` 鬆擇碁｡ｯ遉ｺ迯主刀闊ｸｭ迯手€ ID縲
    - 謠蝉ｾ幃♀謌ｲ謗ｧ蛻ｶ謖蛾亥福蜍輔€∵歓螟ｧ迯弱€梨髢峨€∵告蜃ｺ縲∵眠蠅橸ｼ会ｼ御ｸｦ謨ｴ蜷 Socket.io 隗ｸ逋ｼ謖ｻ､縲

### Documentation
- 驥肴紛譁ｻｶ譫ｶ讒九€

## [2026-05-22] - Support Heroku Unified Deployment
- 譁ｰ蠅樊ｹ逶ｮ骭 `Procfile`縲～package.json` 闊 `requirements.txt` 莉･謾ｯ謠ｴ Heroku Multi-Buildpack 驛ｨ鄂ｲ縲
- 菫ｮ謾ｹ `backend/app.py`悟刈蜈･莨ｺ譛 `frontend/dist` 髱懈讙疲｡育噪蜉溯闊 Catch-all 霍ｯ逕ｱ縲

## [2026-05-22] - Refactor Hardcoded URLs to Config Vars
- 遘ｻ髯､ `backend/app.py` 闊 `backend/utils/socket_utils.py` 荳ｭ謇€譛牙ｯｫ豁ｻ逧ｼｺ譛榊勣菴榊捩闊ｳ侭蠎ｫ蟇｢ｼ縲
- 蟆主迺ｰ蠅ｮ頑丙 (Config Vars) 謗ｧ蛻ｶ讖溷ｯ迺ｰ蠅嶌萓晁ｨｭ螳夲ｼ啻DATABASE_URL`, `LEGACY_DB_URL`, `WS_URL`, `CORS_ORIGINS`縲

## [2026-06-04] - 邉ｻ邨ｱ貂ｬ隧ｦ鬆擇闊 GitHub 險ｭ螳夐㍾讒
### Added
- backend/endpoints/test_runner.py: 譁ｰ蠅樣占ｨｭ貂ｬ隧ｦ譯井ｾ DEFAULT_TEST_CASES悟桁蜷ｫ蠕 Q_bank:dreammmbot 謠仙叙荵 24 遲ｳ侭闊 Sensor 荳ｲ謗･逧屓隕螳ｹ縲
- backend/endpoints/test_runner.py: 蟇ｦ菴 expected_content 豈泌ｰ埼ｏ霈ｯ梧髪謠ｴ蜍墓譁ｭ玲ｪ｢鬩励€
- frontend/src/pages/TestRunner.jsx: 蝨ｨ貂ｬ隧ｦ譯井ｾ狗ｷｨ霈ｯ蜊€譁ｰ蠅槭€碁先悄譁ｭ怜螳ｹ縲肴ｬｽ阪€
### Changed
- backend/endpoints/upload.py: 蟆 GitHub 蝨也援荳雁さ蜿丙逶ｴ謗･謾ｹراط隶€蜿也腸蠅ｮ頑丙 (GITHUB_TOKEN, GITHUB_REPO, GITHUB_BRANCH, GITHUB_PATH)縲
- frontend/src/pages/AdminPage.jsx: 遘ｻ髯､ GitHub 蝨也援荳雁さ逧 UI 險ｭ螳壼項蝪願迢€諷九€

## [2026-06-04] - 邉ｻ邨ｱ貂ｬ隧ｦ Timeout 菫ｮ豁｣
### Changed
- `frontend/src/pages/TestRunner.jsx`: 蟆€千ｭｸｬ隧ｦ蝓ｷ陦檎噪 API timeout 蠕 30 遘呈署鬮倩 90 遘抵ｼ⠿∩蜈肴ｶ牙所險域凾蝎ｨ謌夜聞譎る俣陌慕炊逧ｸｬ隧ｦ譯井ｾ具ｼ亥ｦ `timer貂ｬ隧ｦ`牙屏蠕檎ｫｯ Socket 騾｣邱 + 讖溷勣莠ｺ陌慕炊 + 雉侭蠎ｫ霈ｪ隧｢逧ｸｽ譎る俣雜℃蜑咲ｫｯ timeout 閠瑚ｪ､蝣ｱ螟ｱ謨励€

## [Unreleased] - 2026-06-08
### 譁ｰ蠅
- 蟆ｶｲ鬆∫€剰ｦｽ蝎ｨ蛻∝恂遉ｺ (favicon) 譖ｴ譁ｰ轤ｺ謖ｮ夂噪閾ｪ險ょ恂遉ｺ縲
- 譁ｼ蟾ｦ蛛ｴ蜉溯蛻玲眠蠅槭€檎ｶｲ霍ｯ閨ｲ驥城峭驕斐€(SocialRadar) 闊€窟I 豢槫ｯ溷勧逅€(AiInsight) 蜈ｩ蛟矩擇縲
- 鬆擇逶ｮ蜑咲ぜ縲梧命蟾･荳ｭ縲咲朽諷具ｼ梧悴萓ｦ丞潟螳梧蠕悟ｰｯｦ菴懷粥閭ｽ縲
- 譖ｴ譁ｰ蠕檎ｫｯ雉侭蠎ｫ逧 pages 闊 permission_settings (OAConfigs)檎ぜ謇€譛牙ｰ域｡亥刈蜈･騾吝蛟区眠鬆擇逧ｬ企剞縲
- 譁ｼ LIFF 蝠丞差邂｡逅擇荳ｭ譁ｰ蠅槭€御ｸ玖ｼ我ｽ懃ｭ皮ｵ先棡 (CSV)縲榊粥閭ｽ碁€城℃ `v_liff_questionnaire_results` 隕門恂逶ｴ謗･蛹ｯ蜃ｺ蜷ｽｿ逕ｨ閠噪菴懃ｭ皮ｴ€骭€

## [2026-06-09] - 邯懷粋謨ｸ謫壽律譛溯ｨ育ｮ嶺ｿｮ豁｣
### Fixed
- backend/app.py: 菫ｮ豁岼蝨ｨ `/api/statistics/keywords` 遶ｯ鮟樔ｸｭ檎文蜑咲ｫｯ蛯ｳ蜈･ `YYYY-MM-DD` 譬ｼ蠑冗噪邨先據譌･譛滓凾梧悴豸ｵ闢句芦逡ｶ螟ｩ 23:59:59 逧撫鬘後€ら樟蟾ｲ閾ｪ蜍慕ぜ `end_time` 陬應ｸ ` 23:59:59`縲
## [2026-06-23] - 客戶端標籤計數與 Rich Menu 路由修復
### Fixed
- `backend/endpoints/customers.py`：修復 `count-by-tags` 端點在 PostgreSQL 執行子查詢時因 LIKE 'U%' 值型別不匹配導致 500 錯誤。
- `frontend/src/pages/RichMenu.jsx`：修復前端呼叫 `/richmenu/drafts` API 報 405 Method Not Allowed 錯誤，並調整 `/richmenu/metadata` 請求 Payload 結構。

## [2026-09-17] - 全方位資安漏洞防禦、多租戶隔離與前端健壯性優化
### Security (安全性防護)
- **全面補齊 40 個未鑑權 API 端點 (A01: Broken Access Control)**：
  - `backend/endpoints/rule_designer.py`：所有規則設計師端點（獲取、新增、修改、刪除規則等 9 個端點）全面掛載 `@token_required` 裝飾器。
  - `backend/endpoints/questionnaire.py`：文字問卷管理（清單、細節、建立、更新、刪除、預覽等 8 個端點）全面掛載 `@token_required`。
  - `backend/endpoints/liff_questionnaire.py`：LIFF 問卷後台管理 7 個端點全面掛載 `@token_required`；嚴格保留 `/public/*` 路由供一般使用者正常作答。
  - `backend/endpoints/db_viewer.py`：`/tables` 與 `/data` 掛載 `@token_required` 與 `@admin_required`，阻絕非管理者探測底層資料表。
  - `backend/app.py`：`/api/projects/stats`、`/api/statistics*`、`/api/history/<user_id>`、`/api/tags`、`/api/users*`、`/api/qa*`、`/api/read*` 掛載 `@token_required`；系統除錯觸發器 `/api/trigger` 與 `/sys-debug` 掛載 `@admin_required`。
- **跨租戶 (Cross-Tenant) 越權漏洞修復**：
  - 在 `backend/auth.py` 中修復原本若傳入不存在 OA ID 會略過驗證的隱患，改為強制檢驗 HTTP 標頭 `X-OA-ID`，非 Admin 角色嚴格比對用戶允許的 OA 清單，全面防堵多租戶越權存取。
- **機敏資訊洩漏與除錯標頭防護 (A05: Security Misconfiguration / CWE-209)**：
  - `backend/app.py` 的 `add_debug_headers` 徹底移除洩漏底層連線字串的 `X-Debug-DB` 標頭。
  - `handle_exception` 在非除錯環境下遮蔽伺服器 Python Traceback 堆疊，避免攻擊者刺探伺服器內部結構。

### Fixed & Stability (正確性與例外狀況防護)
- **PostgreSQL 陣列與純量型別動態相容性**：
  - 修復 `backend/endpoints/rule_designer.py` 在商案資料庫（如 `Q_bank:5013`）中將字串寫入陣列型別欄位 (`content`、`state_in`、`check`) 時引發之 `malformed array literal` 500 錯誤。改為動態查詢 `information_schema.columns`，依型別自動包裝為 Python list 序列化或純量字串。
- **前端防止誤觸重整與未儲存防呆**：
  - `frontend/src/pages/RuleDesigner.jsx` 新增 `window.onbeforeunload` 監聽，在編輯中或開啟彈窗時阻止誤觸 F5、重新整理或關閉視窗造成草稿遺失。
- **網路異常與斷線全域處理**：
  - `frontend/src/api.js` 新增網路斷線與 502/503 伺服器異常事件派發，提升系統在極端網路狀況下的健壯性。

## [2026-11-16] - LIFF 問卷排程時間步進 (5 分鐘) 與前後端時間正規化
### Added & Improved
- **前端時間選擇器 5 分鐘步進與容錯校準 (`frontend/src/pages/LiffQuestionnaire.jsx`)**：
  - 「開始時間」與「結束時間」的 MUI `TextField`（`type="datetime-local"`）加入 `inputProps={{ step: 300 }}`，限制瀏覽器原生選擇器分鐘欄位僅呈現以 5 分鐘為間隔之選項（`00, 05, 10, 15, ..., 55`）。
  - 新增 `roundToNearest5Minutes` 輔助函式：
    - 當使用者以鍵盤直接手動輸入非 5 倍數分鐘時，於 `onBlur` 失焦時自動執行四捨五入對齊至最近的 5 分鐘倍數。
    - 載入歷史問卷（`handleEditSurvey`）時自動對齊分鐘，消除原生 HTML5 表單驗證因歷史非 5 倍數時間引發之 `stepMismatch` 阻擋問題。
    - 在表單送出（`handleSubmit`）時進行防呆檢驗，確保「結束時間必須晚於開始時間」，並正規化送出之 `start_time` 與 `end_time`。
- **後端時間防禦性正規化與檢核 (`backend/endpoints/liff_questionnaire.py`)**：
  - 新增 `_align_to_5_minutes` 函式，在 `_parse_time` 解析 datetime 物件時，自動四捨五入對齊至最接近之 5 分鐘倍數，並將秒數與微秒歸零。
  - 在 `create_survey`（POST）與 `update_survey`（PUT）端點中，加入「結束時間必須晚於開始時間」防呆驗證，若不符則回傳 400 Bad Request，確保入庫資料之正確性與嚴謹度。
