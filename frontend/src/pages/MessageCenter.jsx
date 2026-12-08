import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Swal from 'sweetalert2';
import { useLocation } from 'react-router-dom';
import api from '../api';
import { Send, User, Users, Info, Search, Tag, X, Image as ImageIcon, Mic, Video, Smile, ArrowDown, RefreshCw, MousePointerClick } from 'lucide-react';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../contexts/ToastContext';
import { CircularProgress } from '@mui/material';
import UserAvatar from '../components/UserAvatar';
import TagInput from '../components/TagInput';

// 內部元件：處理帶有 Token 的圖片載入
const AuthenticatedImage = ({ src, alt, style, onClick, onLoad }) => {
    const [imgUrl, setImgUrl] = useState(null);
    const [error, setError] = useState(false);
    const [retryCount, setRetryCount] = useState(0);
    const [isLoaded, setIsLoaded] = useState(false);

    useEffect(() => {
        let isMounted = true;
        setError(false);
        setIsLoaded(false);

        api.get(src, { responseType: 'blob', timeout: 10000 })
            .then(response => {
                if (isMounted) {
                    const url = URL.createObjectURL(response.data);
                    setImgUrl(url);
                }
            })
            .catch(err => {
                console.error("Failed to load authenticated image:", err);
                if (isMounted) {
                    setError(true);
                    if (retryCount < 1) {
                        setTimeout(() => setRetryCount(c => c + 1), 2000);
                    }
                }
            });
        return () => {
            isMounted = false;
        };
    }, [src, retryCount]);

    useEffect(() => {
        return () => {
            if (imgUrl) URL.revokeObjectURL(imgUrl);
        };
    }, [imgUrl]);

    if (error && retryCount >= 1) return (
        <div style={{ ...style, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', backgroundColor: '#333', color: '#888', padding: '10px' }}>
            <ImageIcon size={20} />
            <div style={{ fontSize: '10px', marginTop: '5px' }}>圖片載入失敗</div>
            <button onClick={() => setRetryCount(0)} style={{ fontSize: '10px', marginTop: '5px', padding: '2px 8px' }}>重試</button>
        </div>
    );

    const handleImgLoad = () => {
        setIsLoaded(true);
        if (onLoad) onLoad();
    };

    return (
        <div style={{ position: 'relative', display: 'inline-block' }}>
            {(!imgUrl || !isLoaded) && (
                <div style={{ ...style, width: '150px', height: '100px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#222', color: '#666', fontSize: '10px' }}>
                    載入中...
                </div>
            )}
            {imgUrl && (
                <img
                    src={imgUrl}
                    alt={alt}
                    style={{ ...style, display: isLoaded ? 'block' : 'none' }}
                    onLoad={handleImgLoad}
                    onClick={onClick}
                />
            )}
        </div>
    );
};

const LazyImage = ({ src, alt, style, onLoad, onClick }) => {
    const [isLoaded, setIsLoaded] = useState(false);
    return (
        <div style={{ position: 'relative', display: 'inline-block' }}>
            {!isLoaded && (
                <div style={{ ...style, width: style.width || '120px', height: style.height || '100px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#222', color: '#666', fontSize: '10px', borderRadius: style.borderRadius || '0' }}>
                    載入中...
                </div>
            )}
            <img
                src={src}
                alt={alt}
                style={{ ...style, display: isLoaded ? 'block' : 'none' }}
                onLoad={() => {
                    setIsLoaded(true);
                    if (onLoad) onLoad();
                }}
                onClick={onClick}
            />
        </div>
    );
};

class MessageCenterErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }

    componentDidCatch(error, errorInfo) {
        console.error("MessageCenter Error caught by Boundary:", error, errorInfo);
        this.setState({ errorInfo });
    }

    render() {
        if (this.state.hasError) {
            return (
                <div style={{ padding: '20px', backgroundColor: '#222', color: 'red', height: '100%', overflow: 'auto' }}>
                    <h2>⚠️ 訊息中心畫面崩潰 (React Crash)</h2>
                    <p>請將以下紅色錯誤文字完整截圖或複製給工程師：</p>
                    <pre style={{ backgroundColor: '#111', padding: '15px', color: '#ff4d4d', borderRadius: '8px', fontSize: '13px', whiteSpace: 'pre-wrap' }}>
                        {this.state.error && this.state.error.toString()}
                        <br/><br/>
                        {this.state.errorInfo && this.state.errorInfo.componentStack}
                    </pre>
                    <button onClick={() => window.location.reload()} style={{ marginTop: '20px', padding: '10px 20px', backgroundColor: '#444', color: '#fff', border: 'none', borderRadius: '5px', cursor: 'pointer' }}>
                        重新載入畫面
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

// 輔助函式：正規化標籤字串，將 Python 陣列字串 (如 "['aaa']")、逗號或管線分隔字串徹底拆解為純標籤名陣列
const normalizeTagString = (rawTagsInput) => {
    if (!rawTagsInput) return [];
    const inputStr = typeof rawTagsInput === 'string' ? rawTagsInput : String(rawTagsInput);
    let tags = [];

    // 先以 | 切分（後端 string_agg 預設以 | 聚合多筆記錄）
    const parts = inputStr.split('|');
    parts.forEach(part => {
        let trimmed = part.trim();
        if (!trimmed) return;

        // 若為 ['a', 'b'] 陣列格式
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
            const inner = trimmed.substring(1, trimmed.length - 1);
            inner.split(',').forEach(item => {
                const cleaned = item.trim().replace(/^['"]+|['"]+$/g, '');
                if (cleaned && cleaned !== 'null' && cleaned !== 'undefined' && cleaned !== '[]' && cleaned !== '{}') {
                    tags.push(cleaned);
                }
            });
        } else if (trimmed.includes(',')) {
            trimmed.split(',').forEach(item => {
                const cleaned = item.trim().replace(/^['"]+|['"]+$/g, '');
                if (cleaned && cleaned !== 'null' && cleaned !== 'undefined' && cleaned !== '[]' && cleaned !== '{}') {
                    tags.push(cleaned);
                }
            });
        } else {
            const cleaned = trimmed.replace(/^['"]+|['"]+$/g, '');
            if (cleaned && cleaned !== 'null' && cleaned !== 'undefined' && cleaned !== '[]' && cleaned !== '{}') {
                tags.push(cleaned);
            }
        }
    });

    return [...new Set(tags)];
};

function MessageCenter() {
    const location = useLocation();
    const [users, setUsers] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [currentUserInfo, setCurrentUserInfo] = useState(null);
    const selectedUserRef = useRef(null);
    const messagesCacheRef = useRef({});
    const [messages, _setMessages] = useState([]);
    const messagesRef = useRef([]); // 新增 Ref 用於解決 setInterval 閉包問題
    
    // 維持 messagesRef 與 messages state 同步
    useEffect(() => {
        messagesRef.current = messages;
    }, [messages]);
    
    const setMessages = React.useCallback((action) => {
        _setMessages(prev => {
            const nextMsg = typeof action === 'function' ? action(prev) : action;
            if (selectedUserRef.current && Array.isArray(nextMsg) && nextMsg.length > 0) {
                messagesCacheRef.current[selectedUserRef.current] = nextMsg;
            }
            return nextMsg;
        });
    }, []);

    const [input, setInput] = useState('');
    const [tagInput, setTagInput] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingUsers, setLoadingUsers] = useState(false);
    const [loadingChat, setLoadingChat] = useState(false);
    const [hasMoreHistory, setHasMoreHistory] = useState(true);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const fullHistoryLoadedRef = useRef(false);
    const { showToast } = useToast();
    const lastSendTimeRef = useRef(0);
    const [isSending, setIsSending] = useState(false);
    const isSendingRef = useRef(false);

    // 追蹤正在進行中的標籤操作，避免 fetchUsers 用伺服器舊資料覆蓋樂觀更新
    // 格式: { [userId]: { [tagName]: timestamp } } - 儲存操作發生的時間戳記
    const pendingTagDeletionsRef = useRef({});
    const pendingTagAdditionsRef = useRef({});

    // --- 搜尋與篩選狀態 ---
    const [chatTypeTab, setChatTypeTab] = useState('all');       // 頁籤：'all' | 'personal' | 'group'
    const [searchQuery, setSearchQuery] = useState('');          // 用戶清單搜尋（user_id / 名稱）
    const [selectedTagFilters, setSelectedTagFilters] = useState([]); // 標籤篩選
    const [messageSearch, setMessageSearch] = useState('');       // 對話內容搜尋
    const [fetchUsersInterval, setFetchUsersInterval] = useState(5000); // 用戶清單抓取間隔 (15秒 -> 5秒)
    const [sidebarDisplayCount, setSidebarDisplayCount] = useState(15); // 側邊欄視覺分頁
    const [localUnreadCounts, setLocalUnreadCounts] = useState(() => {
        const saved = localStorage.getItem('localUnreadCounts');
        return saved ? JSON.parse(saved) : {};
    });

    // 用來對 searchQuery 做 debounce，避免每一個字都打 API
    const searchTimer = useRef(null);
    const lastKnownTimeRef = useRef({}); // 紀錄每個用戶最後已知的訊息時間，用於比對同步

    useEffect(() => {
        setUsers([]);
        setSelectedUser(null);
        setMessages([]);
        setSearchQuery('');
        setSelectedTagFilters([]);
        setMessageSearch('');
        fetchUsers('', [], chatTypeTab);
    }, [location.pathname]);

    useEffect(() => {
        selectedUserRef.current = selectedUser;
        if (selectedUser) {
            setLoadingChat(true);
            setHasMoreHistory(true); // 重置歷史紀錄狀態，確保能向上載入

            // 預置捲軸狀態，防止舊用戶的「置底」狀態干擾新用戶的記憶位置恢復
            const savedScroll = userScrollPositionsRef.current[selectedUser];
            const wasAtBottom = !savedScroll || savedScroll.distanceFromBottom < 200;
            setIsAtBottom(wasAtBottom);
            isAtBottomRef.current = wasAtBottom;

            const cachedMessages = messagesCacheRef.current[selectedUser];

            if (cachedMessages && cachedMessages.length > 0) {
                // 如果快取命中，瞬間載入畫面
                setMessages(cachedMessages);
                setLoadingChat(false);
                fullHistoryLoadedRef.current = false;
                
                // 標記已讀
                api.post(`/users/${selectedUser}/read`).then(() => {
                    setUsers(prev => prev.map(u => u.user_id === selectedUser ? { ...u, unread_count: 0 } : u));
                }).catch(e => console.error("Failed to mark as read", e));
                
                // 背景補齊完整歷史紀錄（包含群發訊息 bc_）
                fetchHistory(selectedUser);
            } else {
                setMessages([]); // 切換用戶時立即清空舊訊息，避免畫面殘留與捲軸誤判
                fetchHistory(selectedUser);
                fullHistoryLoadedRef.current = false; // 重置全量載入狀態
            }

            setMessageSearch(''); // 切換用戶時清除對話搜尋
        }
    }, [selectedUser]);

    // 同步 currentUserInfo 到當前找到的最新資料
    useEffect(() => {
        if (selectedUser && users.length > 0) {
            const found = users.find(u => u.user_id === selectedUser);
            if (found) {
                setCurrentUserInfo(found);
            }
        }
    }, [selectedUser, users]);

    // 當搜尋條件或頁籤改變，debounce 後重新抓取用戶，並重置側邊欄顯示數量
    useEffect(() => {
        setSidebarDisplayCount(15); // 搜尋條件變動時重置
        setLoadingUsers(true);
        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(() => {
            fetchUsers(searchQuery, selectedTagFilters, chatTypeTab);
        }, 300);
        return () => { if (searchTimer.current) clearTimeout(searchTimer.current); };
    }, [searchQuery, selectedTagFilters, chatTypeTab]);

    const fetchUsers = async (q = '', tags = [], type = chatTypeTab) => {
        try {
            const params = { type };
            if (q) params.q = q;
            if (tags.length > 0) params.tag = tags.join(',');
            const resp = await api.get('/users', { params });
            let newUsers = Array.isArray(resp.data) ? resp.data : [];
            newUsers = newUsers.filter(u => u.user_id && !u.user_id.startsWith('bc_') && !['yzuadmin', 'all', 'system'].includes(u.user_id) && u.name !== 'yzuadmin');
            
            // 預先寫入最新 10 筆歷史訊息的快取，確保點擊時瞬間載入
            newUsers.forEach(u => {
                if (u.recent_messages && Array.isArray(u.recent_messages) && !messagesCacheRef.current[u.user_id]) {
                    messagesCacheRef.current[u.user_id] = [...u.recent_messages].reverse();
                }
            });

            setLocalUnreadCounts(prev => {
                const newCounts = { ...prev };
                const cachedTimes = JSON.parse(localStorage.getItem('user_last_times') || '{}');
                let countsChanged = false;

                newUsers.forEach(u => {
                    if (u.user_id === selectedUser) {
                        if (newCounts[u.user_id] !== 0) {
                            newCounts[u.user_id] = 0;
                            countsChanged = true;
                        }
                        cachedTimes[u.user_id] = u.last_time;
                    } else if (u.last_time && cachedTimes[u.user_id] !== u.last_time) {
                        if (new Date(u.last_time) > new Date(cachedTimes[u.user_id] || 0)) {
                            newCounts[u.user_id] = (newCounts[u.user_id] || 0) + 1;
                        }
                        cachedTimes[u.user_id] = u.last_time;
                        countsChanged = true;
                    }
                });

                if (countsChanged) {
                    localStorage.setItem('localUnreadCounts', JSON.stringify(newCounts));
                    localStorage.setItem('user_last_times', JSON.stringify(cachedTimes));
                    return newCounts;
                }
                return prev;
            });
            setUsers(prev => {
                const updatedUsers = newUsers.map(nu => {
                    let result = nu;
                    // --- 標籤操作護欄 (10秒機制) ---
                    const now = Date.now();
                    // 1. 第一時間將伺服器回傳之 tags 徹底拆解為純標籤名陣列（消除最外層 [、] 與引號）
                    let tagParts = normalizeTagString(result.tags);

                    // 2. 處理刪除護欄：濾掉 10 秒內被刪除的標籤
                    const pendingDels = pendingTagDeletionsRef.current[nu.user_id];
                    if (pendingDels) {
                        tagParts = tagParts.filter(t => {
                            const deletedAt = pendingDels[t];
                            if (deletedAt && (now - deletedAt < 10000)) return false;
                            if (deletedAt) delete pendingDels[t]; // 清理過期紀錄
                            return true;
                        });
                    }

                    // 3. 處理新增護欄：比對純文字標籤，若未包含才追加
                    const pendingAdds = pendingTagAdditionsRef.current[nu.user_id];
                    if (pendingAdds) {
                        Object.entries(pendingAdds).forEach(([t, addedAt]) => {
                            if (now - addedAt < 10000) {
                                if (!tagParts.includes(t)) {
                                    tagParts.push(t);
                                }
                            } else {
                                delete pendingAdds[t]; // 清理過期紀錄
                            }
                        });
                    }

                    result = { ...result, tags: tagParts.join('|') };
                    return result;
                });
                return updatedUsers;
            });

            // 同步邏輯：如果選中的用戶在列表獲取時有新時間戳，立刻發起 fetchHistory
            const currentSelectedObj = newUsers.find(u => u.user_id === selectedUserRef.current);
            if (currentSelectedObj && currentSelectedObj.last_time && lastKnownTimeRef.current[currentSelectedObj.user_id] !== currentSelectedObj.last_time) {
                lastKnownTimeRef.current[currentSelectedObj.user_id] = currentSelectedObj.last_time;
                fetchHistory(selectedUserRef.current, true);
            }
            
            // 更新所有用戶的 lastKnownTimeRef
            newUsers.forEach(u => {
                if (u.last_time) lastKnownTimeRef.current[u.user_id] = u.last_time;
            });

            // 處理從其他頁面跳轉時的 userId 參數
            const urlParams = new URLSearchParams(location.search);
            const targetUserId = urlParams.get('userId');

            if (targetUserId) {
                if (selectedUserRef.current !== targetUserId) {
                    setSelectedUser(targetUserId);
                }
            } else if (newUsers.length > 0 && !selectedUserRef.current) {
                setSelectedUser(newUsers[0].user_id);
            }
        } catch (err) {
            console.error('Error fetching users:', err);
        } finally {
            setLoading(false);
            setLoadingUsers(false);
        }
    };

    const getCurrentUserTags = (userObj) => {
        const user = userObj || users.find(u => u.user_id === selectedUser);
        if (!user || !user.tags) return [];
        return normalizeTagString(user.tags);
    };

    // --- 輔助：格式化側邊欄的最後一則訊息 ---
    const formatSidebarMessage = (userObj) => {
        const msgString = userObj.last_message;
        const category = (userObj.last_message_category || '').toLowerCase();

        if (category === 'join') return '機器人已加入群組';
        if (category === 'leave') return '機器人已退出群組';
        if (category === 'image') return '[圖片訊息]';
        if (category === 'video') return '[影片訊息]';
        if (category === 'audio') return '[語音訊息]';
        if (category === 'sticker') return '[貼圖訊息]';

        if (!msgString) return '';
        try {
            const parsed = JSON.parse(msgString);
            const targetObj = Array.isArray(parsed) && parsed.length > 0 ? parsed[0] : parsed;
            if (targetObj && typeof targetObj === 'object' && targetObj.type) {
                switch (targetObj.type) {
                    case 'text': return targetObj.text || '[文字訊息]';
                    case 'image': return '[圖片訊息]';
                    case 'video': return '[影片訊息]';
                    case 'audio': return '[語音訊息]';
                    case 'location': return '[位置訊息]';
                    case 'sticker': return '[貼圖訊息]';
                    case 'flex': return targetObj.altText || '圖文訊息';
                    case 'template': return '[樣板訊息]';
                    case 'carousel': return '[輪播訊息]';
                    case 'imagemap': return '[圖片選單]';
                    default: return `[${targetObj.type}]`;
                }
            }
        } catch (e) {
            // 解析失敗，非 JSON 格式
        }
        if (typeof msgString === 'string') {
            if (msgString.startsWith('MSG|')) return msgString.substring(4);
            // 舊版 `formatSidebarMessage` 已經整合移至頂部，因為它跟 fetchHistory 在相近的範疇，以下原本重複的即被移除
        }
        return msgString;
    };

    const abortControllerRef = useRef(null);
    const layoutRef = useRef({ scrollHeight: 0, scrollTop: 0, isUpdatingHistory: false });

    // 處理向上加載歷史訊息後的捲軸位置回復
    React.useLayoutEffect(() => {
        if (layoutRef.current.isUpdatingHistory && chatContainerRef.current) {
            const { scrollHeight: prevScrollHeight, scrollTop: prevScrollTop } = layoutRef.current;
            const currentScrollHeight = chatContainerRef.current.scrollHeight;
            chatContainerRef.current.scrollTop = prevScrollTop + (currentScrollHeight - prevScrollHeight);
            layoutRef.current.isUpdatingHistory = false;
        }
    }, [messages]);

    const fetchHistory = async (userId, isPolling = false) => {
        try {
            if (!isPolling) {
                if (abortControllerRef.current) abortControllerRef.current.abort();
                abortControllerRef.current = new AbortController();
            }

            const signal = isPolling ? undefined : abortControllerRef.current.signal;

            if (isPolling) {
                // 增量式輪詢：只抓最新一筆之後的新訊息
                // 使用 Ref 確保在計時器閉包中能抓到最新狀態
                const currentMsgs = messagesRef.current;
                const latestTimestamp = currentMsgs.length > 0 ? currentMsgs[currentMsgs.length - 1].timestamp : null;
                if (!latestTimestamp) return;

                const resp = await api.get(`/history/${userId}`, {
                    params: { after: latestTimestamp }
                });

                if (selectedUserRef.current === userId && Array.isArray(resp.data) && resp.data.length > 0) {
                    setMessages(prev => {
                        const existingKeys = new Set(prev.map(m => m.timestamp + m.content));
                        const uniqueNew = resp.data.filter(m => {
                            if (!m || !m.timestamp || existingKeys.has(m.timestamp + m.content)) return false;
                            if (m.content && (m.content === '[text]' || m.content.startsWith('QA|') || m.content.startsWith('set_tag|') || m.content.startsWith('del_tag|') || m.content.startsWith('bmcast|') || m.content.startsWith('cron|'))) return false;
                            return true;
                        });
                        if (uniqueNew.length > 0) {
                            const realNew = uniqueNew.filter(m => {
                                const cat = (m.category || '').toLowerCase();
                                return !['sensor', 'postback', 'follow', 'unfollow', 'beacon', 'cron', 'bmcast'].includes(cat);
                            });
                            
                            if (realNew.length > 0) {
                                const latestReal = realNew[realNew.length - 1];
                                // 同步更新側邊欄用戶狀態
                                setUsers(currentUsers => currentUsers.map(u => u.user_id === userId ? {
                                    ...u,
                                    last_message: latestReal.content,
                                    last_time: latestReal.timestamp,
                                    last_message_category: latestReal.category
                                } : u));
                            }
                            
                            const latestAny = uniqueNew[uniqueNew.length - 1];
                            // 更新最後已知時間
                            lastKnownTimeRef.current[userId] = latestAny.timestamp;

                            return [...prev, ...uniqueNew];
                        }
                        return prev;
                    });
                }
                return;
            }

            // 初次載入：只抓最新 50 筆（不再發第二次全撈）
            const resp = await api.get(`/history/${userId}?limit=50`, { signal });
            if (selectedUserRef.current === userId) {
                const loadedMessages = Array.isArray(resp.data) ? resp.data : [];
                const filteredMessages = loadedMessages.filter(m => {
                    if (!m) return false;
                    if (m.content && (m.content === '[text]' || m.content.startsWith('QA|') || m.content.startsWith('set_tag|') || m.content.startsWith('del_tag|') || m.content.startsWith('bmcast|') || m.content.startsWith('cron|'))) return false;
                    return true;
                });
                setMessages(filteredMessages);
                setHasMoreHistory(loadedMessages.length >= 50); // 如果原始不足 50 筆代表已無更舊的訊息
                setLoadingChat(false);
            }

            // 標記已讀
            api.post(`/users/${userId}/read`).then(() => {
                setUsers(prev => prev.map(u => u.user_id === userId ? { ...u, unread_count: 0 } : u));
            }).catch(e => console.error("Failed to mark as read", e));
        } catch (error) {
            if (error.name !== 'CanceledError') {
                console.error('Error fetching history:', error);
                setLoadingChat(false); // 確保出錯時也會關閉載入中狀態
            }
        }
    };

    // 向上滾動時載入更舊的訊息
    const loadOlderMessages = async () => {
        if (loadingOlder || !hasMoreHistory || !selectedUser || messages.length === 0) return;
        setLoadingOlder(true);
        try {
            const oldestTimestamp = messages[0]?.timestamp;
            if (!oldestTimestamp) {
                setHasMoreHistory(false);
                return;
            }

            const resp = await api.get(`/history/${selectedUser}`, {
                params: { limit: 50, before: oldestTimestamp }
            });

            const newMessages = Array.isArray(resp.data) ? resp.data : [];

            if (selectedUserRef.current === selectedUser && newMessages.length > 0) {
                setMessages(prev => {
                    // 過濾掉可能重複的訊息，確保穩定陣列與避免型別錯誤
                    const existingKeys = new Set(prev.map(m => m.timestamp + m.content));
                    const uniqueNew = newMessages.filter(m => {
                        if (!m || !m.timestamp || existingKeys.has(m.timestamp + m.content)) return false;
                        if (m.content && (m.content === '[text]' || m.content.startsWith('QA|') || m.content.startsWith('set_tag|') || m.content.startsWith('del_tag|') || m.content.startsWith('bmcast|') || m.content.startsWith('cron|'))) return false;
                        return true;
                    });
                    
                    if (uniqueNew.length > 0) {
                        // 記錄當前捲軸位置，以便插入舊訊息後保持瀏覽位置
                        if (chatContainerRef.current) {
                            layoutRef.current.scrollHeight = chatContainerRef.current.scrollHeight;
                            layoutRef.current.scrollTop = chatContainerRef.current.scrollTop;
                            layoutRef.current.isUpdatingHistory = true;
                        }
                        return [...uniqueNew, ...prev];
                    }
                    return prev;
                });
            }
            if (!Array.isArray(resp.data) || resp.data.length < 50) {
                setHasMoreHistory(false);
            }
        } catch (error) {
            console.error('Error loading older messages:', error);
            setHasMoreHistory(false);
        } finally {
            setLoadingOlder(false);
        }
    };

    // --- 全部已讀 ---
    const handleMarkAllRead = () => {
        const now = new Date().toISOString();
        users.forEach(u => {
            localStorage.setItem(`lastRead_${u.user_id}`, now);
        });
        setLocalUnreadCounts({});
        localStorage.setItem('localUnreadCounts', '{}');
        // 強制重新渲染排序
        setFetchUsersInterval(100); // 縮短下次抓取時間來觸發更新
        setTimeout(() => setFetchUsersInterval(15000), 1000);
    };

    // --- 輔助：未讀判斷 (基於本地快取的最後讀取時間) ---
    const isUserUnread = (user) => {
        if (!user.last_time) return false;
        if (selectedUser === user.user_id) return false;

        const lastReadTime = localStorage.getItem(`lastRead_${user.user_id}`);
        if (!lastReadTime) return true; // 從未讀取過，視為未讀

        return new Date(user.last_time) > new Date(lastReadTime);
    };

    // 搜尋時全撈完整歷史紀錄（確保搜尋能覆蓋所有訊息）
    const loadFullHistory = async () => {
        if (fullHistoryLoadedRef.current || !selectedUserRef.current) return;
        fullHistoryLoadedRef.current = true;
        try {
            const currentUserId = selectedUserRef.current;
            const resp = await api.get(`/history/${currentUserId}`);
            if (selectedUserRef.current === currentUserId) {
                const fullMessages = Array.isArray(resp.data) ? resp.data : [];
                const filteredFull = fullMessages.filter(m => {
                    if (!m) return false;
                    if (m.content && (m.content === '[text]' || m.content.startsWith('QA|') || m.content.startsWith('set_tag|') || m.content.startsWith('del_tag|') || m.content.startsWith('bmcast|') || m.content.startsWith('cron|'))) return false;
                    return true;
                });
                setMessages(filteredFull);
                setHasMoreHistory(false);
            }
        } catch (error) {
            console.error('Error loading full history:', error);
            fullHistoryLoadedRef.current = false; // 失敗時允許重試
        }
    };

    // --- 輔助：排序後的用戶清單 (嚴格時間遞減，最新時間排最上面) ---
    const sortedUsers = React.useMemo(() => {
        return [...users].sort((a, b) => {
            const aTime = new Date(a.last_time || 0).getTime();
            const bTime = new Date(b.last_time || 0).getTime();
            if (bTime !== aTime) {
                return bTime - aTime;
            }
            return (a.user_id || '').localeCompare(b.user_id || '');
        });
    }, [users]);

    // 更新讀取時間
    useEffect(() => {
        if (selectedUser) {
            localStorage.setItem(`lastRead_${selectedUser}`, new Date().toISOString());
            setLocalUnreadCounts(prev => {
                if (prev[selectedUser] === 0) return prev;
                const updated = { ...prev, [selectedUser]: 0 };
                localStorage.setItem('localUnreadCounts', JSON.stringify(updated));
                return updated;
            });
        }
    }, [selectedUser, messages]);

    // 整合後的單一輪詢計時器 (3秒循環，分頁切換至背景時自動停用)
    useEffect(() => {
        let tickCount = 0;
        const pollInterval = setInterval(() => {
            if (document.hidden) return; // 頁面處於背景時暫停輪詢，防止背後耗盡 Heroku 連線與 Worker
            tickCount++;
            
            // 1. 每 3 秒檢查當前選中用戶的增量訊息 (3s)
            if (selectedUserRef.current && (Date.now() - lastSendTimeRef.current > 1000)) {
                fetchHistory(selectedUserRef.current, true);
            }

            // 2. 每 15 秒更新一次側邊欄用戶清單 (15s)
            // 只有在沒有搜尋查詢時才自動更新
            if (tickCount % 5 === 0 && !searchQuery) {
                fetchUsers(searchQuery, selectedTagFilters, chatTypeTab);
            }
        }, 3000);

        return () => clearInterval(pollInterval);
    }, [selectedUser, searchQuery, selectedTagFilters, chatTypeTab]);

    // 捲軸功能與新訊息偵測
    const messagesEndRef = useRef(null);
    const chatContainerRef = useRef(null);
    const [isAtBottom, setIsAtBottom] = useState(true);
    const isAtBottomRef = useRef(true);
    const [showNewMsgBtn, setShowNewMsgBtn] = useState(false);
    const prevMessagesLengthRef = useRef(0);
    const userScrollPositionsRef = useRef({});
    const isRestoringRef = useRef(false);

    const scrollToBottom = (smooth = true) => {
        if (chatContainerRef.current) {
            const { scrollHeight } = chatContainerRef.current;
            chatContainerRef.current.scrollTo({
                top: scrollHeight,
                behavior: smooth ? "smooth" : "auto"
            });
        }
        setIsAtBottom(true);
        isAtBottomRef.current = true;
        setShowNewMsgBtn(false);
    };

    const handleScroll = (e) => {
        const { scrollTop, scrollHeight, clientHeight } = e.target;
        const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
        const bottom = distanceFromBottom < 200;
        if (!isRestoringRef.current) {
            setIsAtBottom(bottom);
            isAtBottomRef.current = bottom;
            if (bottom) setShowNewMsgBtn(false);
        }

        // 向上滑到頂部時自動載入更舊的訊息
        if (scrollTop < 80 && hasMoreHistory && !loadingOlder && !isRestoringRef.current) {
            loadOlderMessages();
        }

        if (selectedUser && e.target && messages.length > 0) {
            userScrollPositionsRef.current[selectedUser] = {
                distanceFromBottom,
                scrollTop
            };
        }
    };

    React.useLayoutEffect(() => {
        if (layoutRef.current.isUpdatingHistory && chatContainerRef.current) {
            const container = chatContainerRef.current;
            const heightDiff = container.scrollHeight - layoutRef.current.scrollHeight;
            container.scrollTop = layoutRef.current.scrollTop + heightDiff;
        }
    }, [messages]);

    useEffect(() => {
        if (messages.length > 0) {
            const isInitialLoad = prevMessagesLengthRef.current === 0;
            const hasNewMessages = messages.length > prevMessagesLengthRef.current;
            const isHistoryLoad = layoutRef.current.isUpdatingHistory;

            if (isInitialLoad) {
                isRestoringRef.current = true;
                // 檢查是否有前次停留的捲動紀錄
                const savedScroll = userScrollPositionsRef.current[selectedUser];
                if (savedScroll !== undefined && chatContainerRef.current) {
                    if (savedScroll.distanceFromBottom >= 200) {
                        chatContainerRef.current.scrollTop = savedScroll.scrollTop;
                        setTimeout(() => {
                            if (chatContainerRef.current) {
                                chatContainerRef.current.scrollTop = savedScroll.scrollTop;
                            }
                            isRestoringRef.current = false;
                        }, 150);
                    } else {
                        setTimeout(() => scrollToBottom(false), 50);
                        setTimeout(() => {
                            scrollToBottom(false);
                            isRestoringRef.current = false;
                        }, 250);
                    }
                } else {
                    setTimeout(() => scrollToBottom(false), 50);
                    setTimeout(() => {
                        scrollToBottom(false);
                        isRestoringRef.current = false;
                    }, 350);
                }
            } else if (isHistoryLoad) {
                // Do nothing, scroll handled by useLayoutEffect
            } else if (isAtBottom && hasNewMessages) {
                setTimeout(() => scrollToBottom(true), 50);
            } else if (hasNewMessages) {
                setShowNewMsgBtn(true);
            }
            prevMessagesLengthRef.current = messages.length;
            layoutRef.current.isUpdatingHistory = false;
        } else {
            prevMessagesLengthRef.current = 0;
            layoutRef.current.isUpdatingHistory = false;
        }
    }, [messages]);

    useEffect(() => {
        prevMessagesLengthRef.current = 0;

        // 切換用戶時，檢查是否有舊紀錄來決定 isAtBottom 的初始狀態
        const savedScroll = userScrollPositionsRef.current[selectedUser];
        if (savedScroll !== undefined) {
            const bottom = savedScroll.distanceFromBottom < 100;
            setIsAtBottom(bottom);
            isAtBottomRef.current = bottom;
        } else {
            setIsAtBottom(true);
            isAtBottomRef.current = true;
        }

        setShowNewMsgBtn(false);
    }, [selectedUser]);

    const [availableTags, setAvailableTags] = useState([]);

    const fetchAvailableTags = async () => {
        try {
            const resp = await api.get('/tags');
            // 後端已經處理過一部分，前端使用 normalizeTagString 確保徹底剝離所有括號與引號
            const rawTags = resp.data || [];
            const cleanedTags = [];
            rawTags.forEach(t => {
                const parsed = normalizeTagString(t);
                cleanedTags.push(...parsed);
            });
            setAvailableTags([...new Set(cleanedTags)]);
        } catch (err) {
            console.error('Error fetching tags:', err);
        }
    };

    useEffect(() => {
        setAvailableTags([]);
        fetchAvailableTags();
    }, [location.pathname]);

    const sendMessage = async () => {
        if (isSendingRef.current || !selectedUser || !input.trim()) return;
        
        isSendingRef.current = true;
        const messageToSend = input;
        try {
            setIsSending(true);
            // Optimistic clear to prevent immediate double-press issues
            setInput('');
            
            const isGroupTarget = Boolean(
                currentUserInfo?.is_group ||
                (typeof selectedUser === 'string' && (selectedUser.startsWith('C') || selectedUser.startsWith('R')))
            );
            await api.post('/trigger', {
                user: selectedUser,
                message: `MSG|${messageToSend}`,
                type: 'Sensor',
                api_index: 0,
                ...(isGroupTarget ? { groupid: selectedUser } : {})
            });
            // 避免樂觀更新造成訊息重複 (由於前後端 timestamp 些微差異)，改為直接向後端抓取
            lastSendTimeRef.current = 0; // 允許立刻 polling
            fetchHistory(selectedUser, true);
        } catch (err) {
            showToast('發送失敗: ' + err.message, 'error');
            // Restore input if failed and it has not been replaced
            setInput(prev => prev === '' ? messageToSend : prev);
        } finally {
            setIsSending(false);
            isSendingRef.current = false;
        }
    };

    const handleAddTag = async () => {
        if (!tagInput || tagInput.length === 0 || !selectedUser) return;
        
        const userId = selectedUser;
        const tagNames = tagInput.map(t => String(t).trim()).filter(t => t);
        if (tagNames.length === 0) return;

        // 將標籤加入「正在新增中」的追蹤清單，紀錄時間戳記，護欄時間為 10 秒
        if (!pendingTagAdditionsRef.current[userId]) {
            pendingTagAdditionsRef.current[userId] = {};
        }
        tagNames.forEach(tagName => {
            pendingTagAdditionsRef.current[userId][tagName] = Date.now();
        });

        setTagInput([]);

        try {
            // 對齊外部機器人格式：以純文字格式發送 set_tag|{tag}
            await Promise.all(
                tagNames.map(tagName =>
                    api.post('/trigger', {
                        user: userId,
                        message: `set_tag|${tagName}`,
                        type: 'Sensor',
                        api_index: 0
                    })
                )
            );
            showToast(`已新增標籤: ${tagNames.join(', ')}`, 'success');
            fetchAvailableTags(); // 立即重新整理標籤篩選清單
            
            // API 成功後，等待一段時間再觸發刷新，fetchUsers 的過濾邏輯會利用時間戳記維持穩定
            setTimeout(() => {
                fetchUsers(searchQuery, selectedTagFilters);
            }, 500);
        } catch (err) {
            showToast('新增標籤失敗', 'error');
            // 失敗時清理護欄紀錄
            if (pendingTagAdditionsRef.current[userId]) {
                tagNames.forEach(tagName => {
                    delete pendingTagAdditionsRef.current[userId][tagName];
                });
            }
            fetchUsers(searchQuery, selectedTagFilters);
        }
    };

    const handleDeleteTag = async (tagName) => {
        if (!selectedUser) return;
        const confirmResult = await Swal.fire({
            title: '確定刪除',
            text: `確定要刪除標籤「${tagName}」嗎？`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#ff4d4d',
            cancelButtonColor: '#555',
            confirmButtonText: '確定刪除',
            cancelButtonText: '取消',
            background: '#1E1E1E',
            color: '#fff'
        });
        if (!confirmResult.isConfirmed) return;

        const userId = selectedUser;

        // 將標籤加入「正在刪除中」的追蹤清單，紀錄時間戳記，護欄時間為 10 秒
        if (!pendingTagDeletionsRef.current[userId]) {
            pendingTagDeletionsRef.current[userId] = {};
        }
        pendingTagDeletionsRef.current[userId][tagName] = Date.now();

        // 紀錄刪除當下的時間戳記，以啟動 10 秒穩定護欄
        if (!pendingTagDeletionsRef.current[userId]) {
            pendingTagDeletionsRef.current[userId] = {};
        }
        pendingTagDeletionsRef.current[userId][tagName] = Date.now();

        try {
            await api.post('/trigger', {
                user: userId,
                message: `del_tag|${tagName}`,
                type: 'Sensor',
                api_index: 0
            });
            showToast(`標籤「${tagName}」正在刪除中...`, 'success');
            fetchAvailableTags(); // 立即重新整理標籤篩選清單
            
            // API 成功後，由 fetchUsers 根據護欄邏輯獲取最新狀態
            setTimeout(() => {
                fetchUsers(searchQuery, selectedTagFilters);
            }, 500);
        } catch (err) {
            showToast('刪除標籤失敗', 'error');
            // 刪除失敗：清理護欄紀錄並重新抓取
            if (pendingTagDeletionsRef.current[userId]) {
                delete pendingTagDeletionsRef.current[userId][tagName];
            }
            fetchUsers(searchQuery, selectedTagFilters);
        }
    };

    // 舊版 `formatSidebarMessage` 已經整合移至頂部，以下原本重複的即被移除

    // 輔助函式：提取訊息的可搜尋文本（解決 JSON Unicode 編碼問題）
    const getSearchableText = (m) => {
        const lowerCat = (m?.category || '').toLowerCase();
        if (lowerCat === 'join') return '機器人已加入群組';
        if (lowerCat === 'leave') return '機器人已退出群組';
        let content = m.content || '';
        if (typeof content !== 'string') return '';

        // 嘗試解析 JSON 訊息文本
        if (content.startsWith('{') || content.startsWith('[')) {
            try {
                const parsed = JSON.parse(content);
                if (Array.isArray(parsed)) {
                    return parsed.map(item => {
                        if (item.type === 'text') return item.text || '';
                        if (item.altText) return item.altText;
                        return '';
                    }).filter(Boolean).join(' ');
                }
                if (parsed.type === 'text') return parsed.text || '';
                if (parsed.altText) return parsed.altText;
                // 如果是 Flex 訊息，嘗試抓取 body 內容
                if (parsed.type === 'flex' && parsed.contents) {
                    const bubble = parsed.contents.type === 'carousel' ? parsed.contents.contents[0] : parsed.contents;
                    const body = bubble?.body?.contents || [];
                    return body.map(c => c.text || '').join(' ') || (parsed.altText || '');
                }
            } catch (e) {
                // 解析失敗則回傳原文
            }
        }

        // 移除 MSG| 前綴
        if (content.startsWith('MSG|')) return content.substring(4);

        return content;
    };

    // 聊天室中實際顯示的訊息（過濾掉系統指令與 follow 事件，但不因搜尋而隱藏）
    const displayedMessages = messages.filter(m => {
        const cat = (m.category || '').toLowerCase();
        // 過濾 Postback, Sensor, Follow, Unfollow, Beacon 等不需要顯示給客服看的系統訊息
        if (['sensor', 'follow', 'unfollow', 'postback', 'beacon'].includes(cat)) return false;
        if (typeof m.content === 'string') {
            if (m.content.startsWith('QA|') || m.content === '[text]' || m.content.startsWith('set_tag|') || m.content.startsWith('del_tag|') || m.content.startsWith('bmcast|') || m.content.startsWith('cron|')) return false;
        }
        return true;
    });

    // 搜尋結果列表
    const searchResults = messageSearch.trim() ? displayedMessages.filter(m => {
        const text = getSearchableText(m);
        const search = messageSearch.toLowerCase();
        return text.toLowerCase().includes(search) || (m.content || '').toLowerCase().includes(search);
    }) : [];

    // 跳轉到訊息
    const jumpToMessage = (index) => {
        const element = document.getElementById(`msg-${index}`);
        if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            // 閃爍效果
            element.style.transition = 'background-color 0.3s';
            const originalBg = element.style.backgroundColor;
            element.style.backgroundColor = 'rgba(255, 215, 0, 0.5)';
            setTimeout(() => {
                element.style.backgroundColor = originalBg;
            }, 1000);
        }
    };

    // 輔助函式：高亮搜尋文本
    const highlightText = (text) => {
        if (!text) return '';
        if (typeof text === 'object') {
            try { text = JSON.stringify(text); } catch(e) { text = '[物件]'; }
        }
        text = String(text);
        
        if (!messageSearch.trim()) return text;
        
        const parts = text.split(new RegExp(`(${messageSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
        return (
            <span>
                {parts.map((part, i) => (
                    part.toLowerCase() === messageSearch.toLowerCase() ?
                        <mark key={i} style={{ backgroundColor: 'rgba(255, 215, 0, 0.6)', color: 'black', padding: '0 2px', borderRadius: '2px' }}>{part}</mark> :
                        part
                ))}
            </span>
        );
    };

    const filteredUsers = React.useMemo(() => {
        // This is just to get the count for the "用戶列表 (X)" display
        // The actual filtering for display is handled by `sortedUsers` which uses `fetchUsers` results.
        // This `filteredUsers` is not used for rendering the list itself, only for the count.
        return users.filter(u => {
            const matchesSearch = searchQuery ? (u.name?.toLowerCase().includes(searchQuery.toLowerCase()) || u.user_id?.toLowerCase().includes(searchQuery.toLowerCase())) : true;
            const userTags = getCurrentUserTags(u);
            const matchesTags = selectedTagFilters.length > 0 ? selectedTagFilters.every(tag => userTags.includes(tag)) : true;
            return matchesSearch && matchesTags;
        });
    }, [users, searchQuery, selectedTagFilters]);

    return (
        <div style={{ display: 'flex', height: 'calc(100vh - 120px)', gap: '20px' }}>
            {/* User Sidebar */}
            <div className="card" style={{ width: '300px', display: 'flex', flexDirection: 'column', padding: '15px' }}>
                {/* 搜尋框 */}
                <div style={{ position: 'relative', marginBottom: '10px' }}>
                    <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#666' }} />
                    <input
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="搜尋用戶 ID 或名稱..."
                        style={{ width: '100%', paddingLeft: '35px', paddingRight: searchQuery ? '32px' : '12px', boxSizing: 'border-box' }}
                    />
                    {searchQuery && (
                        <X
                            size={14}
                            style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', color: '#999' }}
                            onClick={() => setSearchQuery('')}
                        />
                    )}
                </div>

                {/* 聊天室類型切換頁籤 (全部 / 個人 / 群組) */}
                <div style={{ display: 'flex', gap: '6px', marginBottom: '12px' }}>
                    {[
                        { key: 'all', label: '全部' },
                        { key: 'personal', label: '個人' },
                        { key: 'group', label: '群組' }
                    ].map(tab => (
                        <button
                            key={tab.key}
                            onClick={() => {
                                setChatTypeTab(tab.key);
                                setSidebarDisplayCount(15);
                            }}
                            style={{
                                flex: 1,
                                padding: '6px 0',
                                fontSize: '12px',
                                fontWeight: chatTypeTab === tab.key ? 'bold' : 'normal',
                                borderRadius: '6px',
                                border: chatTypeTab === tab.key ? '1px solid var(--primary-yellow)' : '1px solid #333',
                                backgroundColor: chatTypeTab === tab.key ? 'rgba(255, 215, 0, 0.15)' : '#222',
                                color: chatTypeTab === tab.key ? 'var(--primary-yellow)' : '#888',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease'
                            }}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <div style={{ fontSize: '12px', color: '#666', display: 'flex', alignItems: 'center', gap: '8px' }}>
                        用戶列表 {loadingUsers ? '' : `(${filteredUsers.length})`}
                        {loadingUsers && <CircularProgress size={12} sx={{ color: '#888' }} />}
                    </div>
                    <button
                        onClick={handleMarkAllRead}
                        className="btn-secondary"
                        style={{ padding: '2px 8px', fontSize: '11px', borderRadius: '4px' }}
                    >
                        全部已讀
                    </button>
                </div>

                {/* 標籤篩選區 */}
                {availableTags.length > 0 && (
                    <div style={{ marginBottom: '12px' }}>
                        <div style={{ fontSize: '11px', color: '#888', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Tag size={11} /> 標籤篩選
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                            <span
                                onClick={() => setSelectedTagFilters([])}
                                style={{
                                    padding: '3px 10px',
                                    borderRadius: '12px',
                                    fontSize: '11px',
                                    cursor: 'pointer',
                                    backgroundColor: selectedTagFilters.length === 0 ? 'var(--primary-yellow)' : 'transparent',
                                    color: selectedTagFilters.length === 0 ? 'black' : '#aaa',
                                    border: `1px solid ${selectedTagFilters.length === 0 ? 'var(--primary-yellow)' : '#555'}`,
                                    transition: 'all 0.15s'
                                }}
                            >全部</span>
                            {availableTags.map((tag, idx) => (
                                <span
                                    key={idx}
                                    onClick={() => {
                                        if (selectedTagFilters.includes(tag)) {
                                            setSelectedTagFilters(selectedTagFilters.filter(t => t !== tag));
                                        } else {
                                            setSelectedTagFilters([...selectedTagFilters, tag]);
                                        }
                                    }}
                                    style={{
                                        padding: '3px 10px',
                                        borderRadius: '12px',
                                        fontSize: '11px',
                                        cursor: 'pointer',
                                        backgroundColor: selectedTagFilters.includes(tag) ? 'rgba(255, 215, 0, 0.15)' : 'transparent',
                                        color: selectedTagFilters.includes(tag) ? 'var(--primary-yellow)' : '#aaa',
                                        border: `1px solid ${selectedTagFilters.includes(tag) ? 'var(--primary-yellow)' : '#555'}`,
                                        transition: 'all 0.15s'
                                    }}
                                >{tag}</span>
                            ))}
                        </div>
                    </div>
                )}

                <div style={{ flex: 1, overflowY: 'auto', paddingRight: '5px' }} onScroll={(e) => {
                    const { scrollTop, scrollHeight, clientHeight } = e.target;
                    if (scrollHeight - scrollTop - clientHeight < 50) {
                        setSidebarDisplayCount(prev => {
                            if (prev >= sortedUsers.length) return prev;
                            return Math.min(prev + 15, sortedUsers.length);
                        });
                    }
                }}>
                    {(loading || (loadingUsers && sortedUsers.length === 0)) ? (
                        Array.from({ length: 8 }).map((_, idx) => (
                            <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px', marginBottom: '8px', borderRadius: '8px', backgroundColor: '#222' }}>
                                <div style={{ width: '34px', height: '34px', borderRadius: '50%', backgroundColor: '#333' }} />
                                <div style={{ flex: 1 }}>
                                    <div style={{ width: '60%', height: '14px', backgroundColor: '#333', borderRadius: '4px', marginBottom: '6px' }} />
                                    <div style={{ width: '80%', height: '12px', backgroundColor: '#333', borderRadius: '4px' }} />
                                </div>
                            </div>
                        ))
                    ) : users.length === 0 ? (
                        <div style={{ color: '#555', fontSize: '13px', textAlign: 'center', marginTop: '20px' }}>
                            {searchQuery || selectedTagFilters.length > 0 ? '找不到符合的用戶' : '尚無用戶'}
                        </div>
                    ) : (
                        <>
                        {sortedUsers.slice(0, sidebarDisplayCount).map(u => {
                            const userTags = getCurrentUserTags(u);
                            const isUnread = isUserUnread(u);
                            return (
                                <div
                                    key={`${u.is_group ? 'g' : 'p'}-${u.user_id}`}
                                    onClick={() => setSelectedUser(u.user_id)}
                                    style={{
                                        padding: '12px',
                                        borderRadius: '8px',
                                        cursor: 'pointer',
                                        marginBottom: '8px',
                                        backgroundColor: selectedUser === u.user_id
                                            ? 'rgba(255, 215, 0, 0.12)'
                                            : (isUnread ? 'rgba(255, 215, 0, 0.04)' : 'transparent'),
                                        border: selectedUser === u.user_id
                                            ? '1px solid var(--primary-yellow)'
                                            : (isUnread ? '1px solid rgba(255, 215, 0, 0.2)' : '1px solid transparent'),
                                        borderLeft: isUnread && selectedUser !== u.user_id
                                            ? '4px solid var(--primary-yellow)'
                                            : (selectedUser === u.user_id ? '4px solid var(--primary-yellow)' : '1px solid transparent'),
                                        position: 'relative',
                                        transition: 'all 0.2s ease'
                                    }}
                                >
                                    {isUnread && (
                                        <div style={{
                                            position: 'absolute',
                                            right: '12px',
                                            top: '12px',
                                            backgroundColor: '#ff4d4f',
                                            color: 'white',
                                            borderRadius: '12px',
                                            minWidth: '16px',
                                            height: '16px',
                                            fontSize: '10px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            padding: '0 4px',
                                            boxShadow: '0 0 5px rgba(255,77,79,0.5)'
                                        }}>
                                            {localUnreadCounts[u.user_id] || 1}
                                        </div>
                                    )}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                        <UserAvatar
                                            userId={u.is_group ? (u.group_id || u.user_id) : u.user_id}
                                            picUrl={u.pic}
                                            isGroup={u.is_group}
                                            size={34}
                                            style={{ flexShrink: 0 }}
                                        />
                                        <div style={{ flex: 1, overflow: 'hidden' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <p style={{ fontWeight: '600', fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', margin: 0 }}>
                                                    {u.name || u.user_id}
                                                </p>
                                                {u.is_group && (
                                                    <span style={{ fontSize: '10px', backgroundColor: 'var(--primary-yellow)', color: '#000', padding: '1px 5px', borderRadius: '4px', fontWeight: 'bold' }}>
                                                        群組
                                                    </span>
                                                )}
                                                {u.is_left && (
                                                    <span style={{ fontSize: '10px', backgroundColor: '#555', color: '#ccc', padding: '1px 5px', borderRadius: '4px' }}>
                                                        已退群
                                                    </span>
                                                )}
                                            </div>
                                            <p style={{ fontSize: '12px', color: '#666', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px', marginBottom: 0 }}>
                                                {formatSidebarMessage(u) || '尚無訊息'}
                                            </p>
                                            {!u.is_group && userTags.length > 0 && (
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px', marginTop: '4px' }}>
                                                    {userTags.slice(0, 3).map((t, i) => (
                                                        <span key={i} style={{ fontSize: '10px', color: '#FFD700', backgroundColor: 'rgba(255,215,0,0.1)', padding: '1px 6px', borderRadius: '8px', border: '1px solid rgba(255,215,0,0.2)' }}>
                                                            {t}
                                                        </span>
                                                    ))}
                                                    {userTags.length > 3 && (
                                                        <span style={{ fontSize: '10px', color: '#666' }}>+{userTags.length - 3}</span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                        {sidebarDisplayCount < sortedUsers.length && (
                            <div style={{ textAlign: 'center', padding: '10px', color: '#666', fontSize: '12px' }}>
                                向下滑動載入更多... ({sidebarDisplayCount}/{sortedUsers.length})
                            </div>
                        )}
                        </>
                    )}
                </div>
            </div>

            {/* Chat Area */}
            <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '0', position: 'relative', minHeight: 0, overflow: 'hidden' }}>
                {selectedUser ? (
                    <>
                        {/* 聊天室 Header：用戶名 + 標籤 + 新增標籤 */}
                        <div style={{ padding: '20px', borderBottom: '1px solid #333', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
                                {currentUserInfo && (
                                    <UserAvatar
                                        userId={currentUserInfo.is_group ? (currentUserInfo.group_id || selectedUser) : currentUserInfo.user_id}
                                        picUrl={currentUserInfo.pic}
                                        isGroup={currentUserInfo.is_group}
                                        size={48}
                                    />
                                )}
                                <div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <h3 style={{ fontSize: '18px', margin: 0 }}>{currentUserInfo?.name || selectedUser}</h3>
                                        {currentUserInfo?.is_group && (
                                            <span style={{ fontSize: '11px', backgroundColor: 'var(--primary-yellow)', color: '#000', padding: '2px 7px', borderRadius: '4px', fontWeight: 'bold' }}>
                                                群組
                                            </span>
                                        )}
                                        {currentUserInfo?.is_left && (
                                            <span style={{ fontSize: '11px', backgroundColor: '#555', color: '#ff7875', padding: '2px 7px', borderRadius: '4px', fontWeight: 'bold' }}>
                                                已退群
                                            </span>
                                        )}
                                    </div>
                                    {!currentUserInfo?.is_group ? (
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                                            {getCurrentUserTags(currentUserInfo).map((t, i) => (
                                                <span key={i} style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '5px',
                                                    backgroundColor: '#333',
                                                    color: '#FFD700',
                                                    padding: '4px 10px',
                                                    borderRadius: '20px',
                                                    fontSize: '12px',
                                                    border: '1px solid rgba(255, 215, 0, 0.3)'
                                                }}>
                                                    {t}
                                                    <button
                                                        onClick={() => handleDeleteTag(t)}
                                                        disabled={pendingTagDeletionsRef.current[selectedUser]?.[t] && (Date.now() - pendingTagDeletionsRef.current[selectedUser][t] < 10000)}
                                                        title={pendingTagDeletionsRef.current[selectedUser]?.[t] && (Date.now() - pendingTagDeletionsRef.current[selectedUser][t] < 10000) ? "刪除中" : "刪除標籤"}
                                                        style={{ 
                                                            background: 'none', 
                                                            border: 'none', 
                                                            color: (pendingTagDeletionsRef.current[selectedUser]?.[t] && (Date.now() - pendingTagDeletionsRef.current[selectedUser][t] < 10000)) ? '#666' : '#ff4d4f', 
                                                            padding: '0', 
                                                            minWidth: 'auto',
                                                            cursor: (pendingTagDeletionsRef.current[selectedUser]?.[t] && (Date.now() - pendingTagDeletionsRef.current[selectedUser][t] < 10000)) ? 'not-allowed' : 'pointer', 
                                                            fontSize: '14px', 
                                                            display: 'flex', 
                                                            alignItems: 'center', 
                                                            opacity: (pendingTagDeletionsRef.current[selectedUser]?.[t] && (Date.now() - pendingTagDeletionsRef.current[selectedUser][t] < 10000)) ? 0.5 : 1 
                                                        }}
                                                    >×</button>
                                                </span>
                                            ))}
                                        </div>
                                    ) : (
                                        <p style={{ margin: '6px 0 0 0', fontSize: '12px', color: '#888' }}>
                                            群組聊天室（全體成員對話共覽）
                                        </p>
                                    )}
                                </div>
                            </div>
                            <div style={{ display: 'flex', gap: '8px', flexShrink: 0, alignItems: 'center' }}>
                                <div style={{ width: '250px' }}>
                                    <TagInput
                                        tags={currentUserInfo?.is_group ? [] : tagInput}
                                        onChange={setTagInput}
                                        disabled={currentUserInfo?.is_group}
                                        placeholder={currentUserInfo?.is_group ? "群組模式不支援標籤" : "選擇或輸入標籤後按 Enter"}
                                    />
                                </div>
                                <button
                                    onClick={handleAddTag}
                                    disabled={currentUserInfo?.is_group || !tagInput || tagInput.length === 0}
                                    title={currentUserInfo?.is_group ? "群組模式不支援新增標籤" : "新增標籤"}
                                    style={{
                                        padding: '6px 15px',
                                        height: '36px',
                                        fontSize: '12px',
                                        backgroundColor: currentUserInfo?.is_group ? '#333' : 'var(--primary-yellow)',
                                        color: currentUserInfo?.is_group ? '#666' : 'black',
                                        borderRadius: '4px',
                                        cursor: (currentUserInfo?.is_group || !tagInput || tagInput.length === 0) ? 'not-allowed' : 'pointer',
                                        border: 'none',
                                        opacity: currentUserInfo?.is_group ? 0.6 : 1
                                    }}
                                >
                                    新增
                                </button>
                            </div>
                        </div>

                        {/* 對話內容搜尋框 */}
                        <div style={{ padding: '10px 20px', borderBottom: '1px solid #222', backgroundColor: '#1a1a1a', position: 'relative' }}>
                            <div style={{ position: 'relative' }}>
                                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#555' }} />
                                <input
                                    value={messageSearch}
                                    onChange={e => {
                                        const val = e.target.value;
                                        setMessageSearch(val);
                                        // 開始搜尋時自動全撈完整歷史紀錄
                                        if (val.trim() && !fullHistoryLoadedRef.current) {
                                            loadFullHistory();
                                        }
                                    }}
                                    placeholder="搜尋對話內容..."
                                    style={{ width: '100%', paddingLeft: '30px', paddingRight: messageSearch ? '30px' : '10px', fontSize: '13px', padding: '6px 10px 6px 30px', boxSizing: 'border-box', backgroundColor: '#252525', border: '1px solid #333', borderRadius: '6px', color: 'inherit' }}
                                />
                                {messageSearch && (
                                    <button
                                        onClick={() => setMessageSearch('')}
                                        style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#666', cursor: 'pointer', padding: '2px', display: 'flex', alignItems: 'center' }}
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>
                            {messageSearch && (
                                <>
                                    <div style={{ fontSize: '11px', color: '#666', marginTop: '4px' }}>
                                        找到 {searchResults.length} 筆符合的訊息
                                    </div>
                                    {searchResults.length > 0 && (
                                        <div style={{
                                            position: 'absolute',
                                            top: '100%',
                                            left: '20px',
                                            right: '20px',
                                            maxHeight: '200px',
                                            overflowY: 'auto',
                                            backgroundColor: '#222',
                                            border: '1px solid #333',
                                            borderRadius: '0 0 8px 8px',
                                            zIndex: 50,
                                            boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                                        }}>
                                            {searchResults.map((m, idx) => {
                                                const globalIndex = messages.indexOf(m);
                                                return (
                                                    <div
                                                        key={idx}
                                                        onClick={() => jumpToMessage(globalIndex)}
                                                        style={{
                                                            padding: '8px 12px',
                                                            borderBottom: '1px solid #333',
                                                            cursor: 'pointer',
                                                            fontSize: '12px',
                                                            transition: 'background-color 0.1s'
                                                        }}
                                                        onMouseEnter={e => e.currentTarget.style.backgroundColor = '#333'}
                                                        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                                                    >
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                                                            <span style={{ color: m.user_id === 'yzuadmin' ? 'var(--primary-yellow)' : '#aaa' }}>
                                                                {m.user_id === 'yzuadmin' ? '管理者' : '用戶'}
                                                            </span>
                                                            <span style={{ color: '#555', fontSize: '10px' }}>
                                                                {m.timestamp && !isNaN(new Date(m.timestamp).getTime()) ? new Date(m.timestamp).toLocaleString() : ''}
                                                            </span>
                                                        </div>
                                                        <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: '#eee' }}>
                                                            {getSearchableText(m)}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* 訊息列表 */}
                        <div
                            ref={chatContainerRef}
                            onScroll={handleScroll}
                            style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px', overflowAnchor: 'auto', minHeight: 0 }}
                        >
                            {loadingChat ? (
                                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <LoadingSpinner message="載入對話中..." />
                                </div>
                            ) : (
                                <>
                                    {hasMoreHistory && !loadingOlder && (
                                        <div 
                                            onClick={loadOlderMessages}
                                            style={{ 
                                                padding: '10px', 
                                                textAlign: 'center', 
                                                color: '#888', 
                                                cursor: 'pointer', 
                                                fontSize: '13px',
                                                borderBottom: '1px solid #222',
                                                marginBottom: '15px',
                                                transition: 'color 0.2s'
                                            }}
                                            onMouseEnter={e => e.currentTarget.style.color = 'var(--primary-yellow)'}
                                            onMouseLeave={e => e.currentTarget.style.color = '#888'}
                                        >
                                            點擊查看更舊的訊息
                                        </div>
                                    )}
                                    {loadingOlder && (
                                        <div style={{ padding: '10px', textAlign: 'center', color: '#888', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                                            <CircularProgress size={16} sx={{ color: 'var(--primary-yellow)' }} />
                                            載入更舊的紀錄...
                                        </div>
                                    )}
                                    {(() => {
                                        let lastDate = null;
                                        return displayedMessages.map((m, i) => {
                                    const validDate = m.timestamp && !isNaN(new Date(m.timestamp).getTime());
                                    const mDate = validDate ? new Date(m.timestamp).toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
                                    const showDateHeader = mDate && mDate !== lastDate;
                                    if (mDate) lastDate = mDate;

                                    const isAdmin = m.user_id === 'yzuadmin' || m.category === 'Response' || m.category === 'sys_reply';
                                    let displayContent = m.content;
                                    if (isAdmin && typeof displayContent === 'string' && displayContent.startsWith('MSG|')) {
                                        displayContent = displayContent.substring(4);
                                    }
                                    
                                    // 防呆：如果 content 是物件，強制轉為字串避免 React "Objects are not valid" 崩潰
                                    if (typeof displayContent === 'object' && displayContent !== null) {
                                        try {
                                            displayContent = JSON.stringify(displayContent, null, 2);
                                        } catch(e) {
                                            displayContent = '[無法解析的複雜物件]';
                                        }
                                    }

                                    const globalIndex = messages.indexOf(m);
                                    const stableKey = m.timestamp ? `${m.timestamp}-${messages.length - globalIndex}` : i;

                                    const handleMediaLoad = () => {
                                        // 使用 Ref 避免 React closure 造成的狀態過期問題
                                        if (isAtBottomRef.current && !isRestoringRef.current) {
                                            // 給延遲確保 DOM 已渲染完畢
                                            setTimeout(() => scrollToBottom(true), 100);
                                        }
                                    };

                                    const renderParsedItem = (parsed) => {
                                        if (!parsed || typeof parsed !== 'object') {
                                            return highlightText(String(parsed || ''));
                                        }
                                        if (parsed.type === 'text' && parsed.text !== undefined) {
                                            return highlightText(parsed.text);
                                        }
                                        if (parsed.type === 'image') {
                                            return (
                                                <LazyImage
                                                    src={parsed.previewImageUrl || parsed.originalContentUrl}
                                                    style={{ maxWidth: '200px', borderRadius: '8px', cursor: 'pointer' }}
                                                    onClick={() => window.open(parsed.originalContentUrl, '_blank')}
                                                    onLoad={handleMediaLoad}
                                                />
                                            );
                                        }
                                        if (parsed.type === 'video') {
                                            return (
                                                <div style={{ maxWidth: '200px' }}>
                                                    <video src={parsed.originalContentUrl} controls poster={parsed.previewImageUrl} style={{ width: '100%', borderRadius: '8px' }} onLoadedData={handleMediaLoad} />
                                                </div>
                                            );
                                        }
                                        if (parsed.type === 'audio') {
                                            return (
                                                <audio controls src={parsed.originalContentUrl} style={{ maxWidth: '200px' }} />
                                            );
                                        }
                                        if (parsed.type === 'sticker' && parsed.stickerId) {
                                            return (
                                                <LazyImage
                                                    src={`https://stickershop.line-scdn.net/stickershop/v1/sticker/${parsed.stickerId}/android/sticker.png`}
                                                    style={{ width: '120px' }}
                                                    alt="Sticker"
                                                    onLoad={handleMediaLoad}
                                                />
                                            );
                                        }
                                        if (parsed.type === 'flex' && parsed.contents) {
                                            const renderFlexBubble = (bubble) => {
                                                const hero = bubble.hero || {};
                                                const body = bubble.body || {};
                                                const title = body.contents?.find(c => c.size === 'xl' || c.weight === 'bold')?.text || bubble.altText || 'Flex Message';
                                                const imageUrl = hero.url;
                                                return (
                                                    <div style={{ backgroundColor: '#fff', color: '#000', borderRadius: '8px', overflow: 'hidden', width: '200px', fontSize: '12px' }}>
                                                        {imageUrl && (
                                                            <LazyImage
                                                                src={imageUrl}
                                                                style={{ width: '100%', height: '100px', objectFit: 'cover' }}
                                                                onLoad={handleMediaLoad}
                                                            />
                                                        )}
                                                        <div style={{ padding: '8px' }}>
                                                            {title && <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>{typeof title === 'object' ? JSON.stringify(title) : String(title)}</div>}
                                                            <div style={{ color: '#666' }}>[Flex 訊息]</div>
                                                        </div>
                                                    </div>
                                                );
                                            };

                                            if (parsed.contents.type === 'carousel' && Array.isArray(parsed.contents.contents)) {
                                                return (
                                                    <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '5px', maxWidth: '300px' }}>
                                                        {parsed.contents.contents.map((b, idx) => (
                                                            <div key={idx} style={{ flexShrink: 0 }}>{renderFlexBubble(b)}</div>
                                                        ))}
                                                    </div>
                                                );
                                            } else {
                                                return renderFlexBubble(parsed.contents);
                                            }
                                        }
                                        return `[${typeof parsed.type === 'object' ? JSON.stringify(parsed.type) : String(parsed.type || '未知格式')}]`;
                                    };

                                    const renderMessageContent = () => {
                                      try {
                                        if (m.category === 'Postback') {
                                            return <div style={{ color: '#aaa', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: '5px' }}><MousePointerClick size={14} /> [這是一個postback訊息]</div>;
                                        }
                                        if (m.category === 'Image') {
                                            const imageUrl = `/line/content/${m.content}`;
                                            return (
                                                <AuthenticatedImage
                                                    src={imageUrl}
                                                    style={{ maxWidth: '200px', borderRadius: '8px', cursor: 'pointer' }}
                                                    onClick={() => {
                                                        api.get(imageUrl, { responseType: 'blob' }).then(res => {
                                                            const url = URL.createObjectURL(res.data);
                                                            window.open(url, '_blank');
                                                        });
                                                    }}
                                                    alt="Line Image"
                                                    onLoad={handleMediaLoad}
                                                />
                                            );
                                        }
                                        if (m.category === 'Audio') return <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'inherit' }}><Mic size={16} /> [語音訊息]</div>;
                                        if (m.category === 'Video') return <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'inherit' }}><Video size={16} /> [影片訊息]</div>;
                                        if (m.category === 'Sticker') {
                                            try {
                                                // Handle content like '{"packageId": "1", "stickerId": "1"}' or just ID
                                                const match = m.content.match(/"stickerId":\s*"(\d+)"/);
                                                const stickerId = match ? match[1] : (m.content.match(/^\d+$/) ? m.content : null);
                                                if (stickerId) return (
                                                    <LazyImage
                                                        src={`https://stickershop.line-scdn.net/stickershop/v1/sticker/${stickerId}/android/sticker.png`}
                                                        style={{ width: '120px' }}
                                                        alt="Sticker"
                                                        onLoad={handleMediaLoad}
                                                    />
                                                );
                                            } catch (e) { }
                                            return <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'inherit' }}><Smile size={16} /> [貼圖訊息]</div>;
                                        }

                                        // 嘗試解析 JSON 格式訊息 (包含 sys_reply, Message, Response 等所有分類中存入的 JSON 物件或陣列)
                                        if (typeof displayContent === 'string' && (displayContent.startsWith('{') || displayContent.startsWith('['))) {
                                            try {
                                                const parsed = JSON.parse(displayContent);
                                                if (Array.isArray(parsed)) {
                                                    return (
                                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                            {parsed.map((item, idx) => (
                                                                <div key={idx}>{renderParsedItem(item)}</div>
                                                            ))}
                                                        </div>
                                                    );
                                                } else if (parsed && typeof parsed === 'object' && parsed.type) {
                                                    return renderParsedItem(parsed);
                                                }
                                            } catch (e) {
                                                // 非標準 JSON 或解析失敗，降級為純文字
                                            }
                                        } else if (typeof displayContent === 'object' && displayContent !== null && displayContent.type) {
                                            return renderParsedItem(displayContent);
                                        }

                                        return highlightText(displayContent);
                                      } catch (err) {
                                        console.error("Render message error:", err, m);
                                        return <span style={{color: '#ff4d4f', fontSize: '12px'}}>[訊息格式無法解析]</span>;
                                      }
                                    };

                                    const lowerCategory = (m.category || '').toLowerCase();
                                    const systemEventLabel =
                                        lowerCategory === 'join'
                                            ? '機器人已加入群組'
                                            : lowerCategory === 'leave'
                                                ? '機器人已退出群組'
                                                : null;

                                    return (
                                        <React.Fragment key={stableKey}>
                                            {showDateHeader && (
                                                <div style={{ textAlign: 'center', margin: '20px 0', position: 'relative' }}>
                                                    <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: '1px', backgroundColor: '#333', zIndex: 0 }}></div>
                                                    <span style={{ backgroundColor: '#1a1a1a', padding: '4px 15px', color: '#888', fontSize: '12px', position: 'relative', zIndex: 1, borderRadius: '12px' }}>{mDate}</span>
                                                </div>
                                            )}
                                            {systemEventLabel ? (
                                                <div id={`msg-${globalIndex}`} style={{ display: 'flex', justifyContent: 'center', margin: '6px 0' }}>
                                                    <span style={{
                                                        backgroundColor: '#2a2a2a',
                                                        color: '#aaa',
                                                        fontSize: '12px',
                                                        padding: '5px 14px',
                                                        borderRadius: '14px',
                                                        border: '1px solid #3a3a3a',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '8px'
                                                    }}>
                                                        <span>{highlightText(systemEventLabel)}</span>
                                                        {validDate && (
                                                            <span style={{ fontSize: '10px', opacity: 0.65 }}>
                                                                {new Date(m.timestamp).toLocaleTimeString()}
                                                            </span>
                                                        )}
                                                    </span>
                                                </div>
                                            ) : (
                                                <div id={`msg-${globalIndex}`} style={{
                                                    alignSelf: isAdmin ? 'flex-end' : 'flex-start',
                                                    maxWidth: '70%',
                                                    padding: '12px 16px',
                                                    borderRadius: '16px',
                                                    backgroundColor: isAdmin ? 'var(--primary-yellow)' : '#333',
                                                    color: isAdmin ? 'black' : 'white',
                                                    wordBreak: 'break-word',
                                                }}>
                                                    {currentUserInfo?.is_group && !isAdmin && (
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                                                            <UserAvatar
                                                                userId={m.user_id}
                                                                picUrl={m.sender_pic}
                                                                groupId={currentUserInfo?.group_id || selectedUser}
                                                                size={20}
                                                            />
                                                            <span style={{ fontSize: '11px', color: '#bbb', fontWeight: '500' }}>
                                                                {m.sender_name || (m.user_id ? `成員(${m.user_id.slice(-4)})` : '群組成員')}
                                                            </span>
                                                        </div>
                                                    )}
                                                    <div style={{ fontSize: '14px' }}>
                                                        {renderMessageContent()}
                                                    </div>
                                                    <p style={{ fontSize: '10px', marginTop: '5px', opacity: 0.6 }}>
                                                        {m.timestamp && !isNaN(new Date(m.timestamp).getTime()) ? new Date(m.timestamp).toLocaleTimeString() : ''}
                                                    </p>
                                                </div>
                                            )}
                                        </React.Fragment>
                                    );
                                });
                            })()}
                                </>
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        {showNewMsgBtn && (
                            <button
                                onClick={scrollToBottom}
                                style={{
                                    position: 'absolute',
                                    bottom: '90px',
                                    right: '30px',
                                    backgroundColor: 'var(--primary-yellow)',
                                    color: '#000',
                                    border: 'none',
                                    borderRadius: '20px',
                                    padding: '8px 15px',
                                    fontSize: '12px',
                                    boxShadow: '0 4px 6px rgba(0,0,0,0.3)',
                                    cursor: 'pointer',
                                    zIndex: 10,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '5px'
                                }}
                            >
                                <ArrowDown size={14} /> 有新訊息
                            </button>
                        )}

                        {/* 訊息輸入框 */}
                        {currentUserInfo?.is_left ? (
                            <div style={{ padding: '20px', borderTop: '1px solid #333', textAlign: 'center', color: '#ff4d4f', backgroundColor: 'rgba(255, 77, 79, 0.1)', fontWeight: 'bold' }}>
                                已退出該群組，無法發送訊息
                            </div>
                        ) : currentUserInfo?.is_following === false ? (
                            <div style={{ padding: '20px', borderTop: '1px solid #333', textAlign: 'center', color: '#ff4d4f', backgroundColor: 'rgba(255, 77, 79, 0.1)' }}>
                                目前用戶已封鎖
                            </div>
                        ) : (
                            <div style={{ padding: '20px', borderTop: '1px solid #333', display: 'flex', gap: '15px' }}>
                                <input
                                    value={input}
                                    onChange={e => setInput(e.target.value)}
                                    onKeyDown={e => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault();
                                            if (!e.repeat) sendMessage();
                                        }
                                    }}
                                    placeholder={isSending ? "正在發送..." : "輸入訊息..."}
                                    style={{ flex: 1, cursor: isSending ? 'not-allowed' : 'text', opacity: isSending ? 0.7 : 1 }}
                                    disabled={isSending}
                                />
                                <button
                                    onClick={sendMessage}
                                    className="primary"
                                    style={{ padding: '0 25px' }}
                                    disabled={isSending || !input.trim()}
                                >
                                    <Send size={20} />
                                </button>
                            </div>
                        )}
                    </>
                ) : (
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#666' }}>
                        請選擇一個用戶開始對話
                    </div>
                )}
            </div>
        </div>
    );
}

export default function MessageCenterBoundary() {
    return (
        <MessageCenterErrorBoundary>
            <MessageCenter />
        </MessageCenterErrorBoundary>
    );
}
