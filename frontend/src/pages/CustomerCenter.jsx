import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Swal from 'sweetalert2';
import { Search, Filter, Download, UserPlus, Users, Tag, Clock, Phone, Mail, MoreHorizontal, ArrowUpDown, ArrowUp, ArrowDown, X, MessageSquare, Plus, Edit2, Check, ChevronDown, Loader2, Info } from 'lucide-react';
import Tooltip from '@mui/material/Tooltip';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api';
import { useToast } from '../contexts/ToastContext';
import UserAvatar from '../components/UserAvatar';
import TagInput from '../components/TagInput';

const CustomerCenter = () => {
  const [activeTab, setActiveTab] = useState('customers');
  const [customers, setCustomers] = useState([]);
  const [groups, setGroups] = useState([]);
  const [tags, setTags] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
  const [filterContext, setFilterContext] = useState({ type: null, value: null });
  const [searchQuery, setSearchQuery] = useState('');
  
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const [filterDraft, setFilterDraft] = useState({ tags: [], joinTime: '全部時間', lastInteractionTime: '全部時間', phone: '全部', email: '全部' });
  const [advancedFilters, setAdvancedFilters] = useState({ tags: [], joinTime: '全部時間', lastInteractionTime: '全部時間', phone: '全部', email: '全部' });

  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [groupForm, setGroupForm] = useState({ mode: 'existing', groupName: '', newGroupName: '', description: '' });
  
  const [isTagModalOpen, setIsTagModalOpen] = useState(false);
  const [tagInput, setTagInput] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  
  const [selectedCustomerForSidebar, setSelectedCustomerForSidebar] = useState(null);
  const [sidebarDetails, setSidebarDetails] = useState({ projects: [], rich_menu: null, tags: [], loading: false });
  const [sidebarTagInput, setSidebarTagInput] = useState([]);

  // Batch Operations State (MVP v1.2)
  const [activeBatchModal, setActiveBatchModal] = useState(null); // 'remove_tags' | 'richmenu' | 'journey'
  const [openBatchMenu, setOpenBatchMenu] = useState(null); // null | 'top' | 'bottom'
  const [availableRichMenus, setAvailableRichMenus] = useState([]);
  const [availableProjects, setAvailableProjects] = useState([]);

  // Modal Sub-Selections
  const [batchTagsToRemove, setBatchTagsToRemove] = useState([]);
  const [batchRichMenuMode, setBatchRichMenuMode] = useState('apply'); // 'apply' | 'unlink'
  const [selectedBatchRichMenuId, setSelectedBatchRichMenuId] = useState('');

  const [batchJourneyMode, setBatchJourneyMode] = useState('enroll'); // 'enroll' | 'stop'
  const [selectedBatchProjectId, setSelectedBatchProjectId] = useState('');
  const [batchStopReason, setBatchStopReason] = useState('');

  // Processing & Result State
  const [batchStatus, setBatchStatus] = useState('idle'); // 'idle' | 'processing' | 'completed'
  const [batchResultData, setBatchResultData] = useState(null);
  const [showFailureDetails, setShowFailureDetails] = useState(false);

  const navigate = useNavigate();
  const { oaId } = useParams();
  const { showToast } = useToast();

  const renderSourceTooltip = (info) => {
    if (!info) return "無來源資訊";
    return (
      <div style={{ padding: '6px 4px', fontSize: '12px', lineHeight: '1.6', color: '#fff' }}>
        <div><strong>來源：</strong>{info.source_name || '人工操作'}</div>
        <div><strong>觸發：</strong>{info.trigger_display || '手動變更'}</div>
        <div><strong>時間：</strong>{info.occurred_at || '無紀錄'}</div>
        {info.setting_url && (
          <div style={{ marginTop: '6px' }}>
            <span 
              onClick={(e) => { 
                e.stopPropagation(); 
                const url = info.setting_url;
                if (url.startsWith('/oa/')) {
                  navigate(url);
                } else {
                  let clean = url.trim().replace(/^\//, '');
                  if (clean === 'rules' || clean.startsWith('rules/')) {
                    clean = clean.replace(/^rules/, 'ruledesigner');
                  }
                  navigate(`/oa/${oaId}/${clean}`);
                }
              }} 
              style={{ color: '#FFD700', textDecoration: 'underline', cursor: 'pointer', fontWeight: 'bold' }}
            >
              前往設定 →
            </span>
          </div>
        )}
      </div>
    );
  };

  const fetchCustomers = async (silent = false) => {
    if (!silent && customers.length === 0) setIsLoading(true);
    try {
      const response = await api.get('/customers?limit=100&offset=0');
      setCustomers(response.data);
      
      if (response.data.length === 100) {
        fetchAllRemainingCustomers(100);
      }
    } catch (error) {
      console.error('Error fetching customers:', error);
      showToast('無法取得客戶名單', 'error');
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  const fetchAllRemainingCustomers = async (startOffset) => {
    let currentOffset = startOffset;
    let hasMore = true;
    while (hasMore) {
      try {
        const res = await api.get(`/customers?limit=100&offset=${currentOffset}`);
        if (res.data && res.data.length > 0) {
          setCustomers(prev => {
            const newCustomers = res.data.filter(c => !prev.some(p => p.user_id === c.user_id));
            return [...prev, ...newCustomers];
          });
          currentOffset += res.data.length;
          hasMore = res.data.length === 100;
        } else {
          hasMore = false;
        }
      } catch (err) {
        console.error('Background fetch failed:', err);
        hasMore = false;
      }
    }
  };

  const fetchGroups = async (silent = false) => {
    if (!silent && groups.length === 0) setIsLoading(true);
    try {
      const response = await api.get('/customers/groups');
      setGroups(response.data);
    } catch (error) {
      console.error('Error fetching groups:', error);
      showToast('無法取得客群列表', 'error');
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  const fetchTags = async (silent = false) => {
    if (!silent && tags.length === 0) setIsLoading(true);
    try {
      const response = await api.get('/customers/tags');
      setTags(response.data);
    } catch (error) {
      console.error('Error fetching tags:', error);
      showToast('無法取得標籤列表', 'error');
    } finally {
      if (!silent) setIsLoading(false);
    }
  };


  const refreshAllData = useCallback(async (isInitial = false) => {
    console.log('refreshAllData triggered');
    // Only show global loading spinner on initial load if we have no data
    if (isInitial && customers.length === 0) setIsLoading(true);
    try {
      console.log('Start fetching all data...');
      await Promise.all([
        fetchCustomers(true).catch(e => console.error('Customers refresh fail:', e)),
        fetchGroups(true).catch(e => console.error('Groups refresh fail:', e)),
        fetchTags(true).catch(e => console.error('Tags refresh fail:', e))
      ]);
      console.log('Data refresh finished');
    } catch (err) {
      console.error('Refresh logic error:', err);
    } finally {
      if (isInitial) setIsLoading(false);
    }
  }, [oaId, customers.length]); // eslint-disable-line

  // Initial load and when OA changes
  useEffect(() => {
    setCustomers([]);
    setGroups([]);
    setTags([]);
    setSelectedUserIds([]);
    setFilterContext({ type: null, value: null });
    setSearchQuery('');
    refreshAllData(true);
  }, [oaId]);

  // Fetch Sidebar Details（僅於切換不同客戶或開關側邊欄時重拉，避免更新標籤或基本欄位時觸發非同步競態覆寫）
  const activeSidebarUserId = selectedCustomerForSidebar?.user_id;
  useEffect(() => {
    if (activeSidebarUserId) {
      const fetchDetails = async () => {
        setSidebarDetails({ projects: [], rich_menu: null, tags: [], loading: true });
        try {
          const resp = await api.get(`/customers/${activeSidebarUserId}/details`);
          setSidebarDetails({
            projects: resp.data.projects || [],
            rich_menu: resp.data.rich_menu || null,
            tags: resp.data.tags || [],
            loading: false
          });
        } catch (err) {
          console.error('Failed to fetch sidebar details:', err);
          setSidebarDetails({ projects: [], rich_menu: null, tags: [], loading: false });
        }
      };
      fetchDetails();
    } else {
      setSidebarDetails({ projects: [], rich_menu: null, tags: [], loading: false });
      setSidebarTagInput([]);
    }
  }, [activeSidebarUserId]);

  // When tab changes, just clear selection and close batch menu
  useEffect(() => {
    setSelectedUserIds([]); // clear selection when tab changes
    setOpenBatchMenu(null);
  }, [activeTab]);


  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const handleView = (type, value, description = '') => {
    setFilterContext({ type, value, description });
    setActiveTab('customers');
    setSelectedUserIds([]);
  };

  const filteredCustomers = useMemo(() => {
    let filtered = customers;
    if (filterContext.type === 'group') {
      filtered = filtered.filter(c => Array.isArray(c.group_name) ? c.group_name.includes(filterContext.value) : c.group_name === filterContext.value);
    } else if (filterContext.type === 'tag') {
      filtered = filtered.filter(c => Array.isArray(c.tag) ? c.tag.includes(filterContext.value) : c.tag === filterContext.value);
    }
    
    // Advanced Filters
    if (advancedFilters.tags.length > 0) {
      filtered = filtered.filter(c => {
        const cTags = Array.isArray(c.tag) ? c.tag : (c.tag ? [c.tag] : []);
        return advancedFilters.tags.some(t => cTags.includes(t));
      });
    }
    
    const now = new Date();
    
    if (advancedFilters.joinTime !== '全部時間') {
      filtered = filtered.filter(c => {
        if (!c.join_time) return false;
        const joinDate = new Date(c.join_time);
        const diffDays = (now - joinDate) / (1000 * 60 * 60 * 24);
        if (advancedFilters.joinTime === '最近7天') return diffDays <= 7;
        if (advancedFilters.joinTime === '最近30天') return diffDays <= 30;
        if (advancedFilters.joinTime === '最近90天') return diffDays <= 90;
        if (advancedFilters.joinTime === '最近一年') return diffDays <= 365;
        return true;
      });
    }

    if (advancedFilters.lastInteractionTime !== '全部時間') {
      filtered = filtered.filter(c => {
        if (!c.last_interaction) return advancedFilters.lastInteractionTime === '超過90天';
        const intDate = new Date(c.last_interaction);
        const diffDays = (now - intDate) / (1000 * 60 * 60 * 24);
        if (advancedFilters.lastInteractionTime === '24小時內') return diffDays <= 1;
        if (advancedFilters.lastInteractionTime === '最近7天') return diffDays <= 7;
        if (advancedFilters.lastInteractionTime === '最近30天') return diffDays <= 30;
        if (advancedFilters.lastInteractionTime === '最近90天') return diffDays <= 90;
        if (advancedFilters.lastInteractionTime === '超過90天') return diffDays > 90;
        return true;
      });
    }
    
    if (advancedFilters.phone !== '全部') {
      filtered = filtered.filter(c => advancedFilters.phone === '是' ? (c.phone && c.phone !== '未設定') : (!c.phone || c.phone === '未設定'));
    }
    
    if (advancedFilters.email !== '全部') {
      filtered = filtered.filter(c => advancedFilters.email === '是' ? (c.email && c.email !== '未設定') : (!c.email || c.email === '未設定'));
    }

    if (searchQuery) {
      const lowerQuery = searchQuery.toLowerCase();
      filtered = filtered.filter(c => {
        const matchesName = c.name && c.name.toLowerCase().includes(lowerQuery);
        const matchesEmail = c.email && c.email.toLowerCase().includes(lowerQuery);
        const matchesPhone = c.phone && c.phone.toLowerCase().includes(lowerQuery);
        const matchesTag = Array.isArray(c.tag) ? c.tag.some(t => t.toLowerCase().includes(lowerQuery)) : (c.tag && c.tag.toLowerCase().includes(lowerQuery));
        
        return matchesName || matchesEmail || matchesPhone || matchesTag;
      });
    }
    return filtered;
  }, [customers, filterContext, searchQuery, advancedFilters]);

  const sortedCustomers = useMemo(() => {
    let sortableItems = [...filteredCustomers];
    if (sortConfig.key !== null) {
      sortableItems.sort((a, b) => {
        if (sortConfig.key === 'tag') {
          const aTags = Array.isArray(a.tag) ? a.tag.join(', ') : '';
          const bTags = Array.isArray(b.tag) ? b.tag.join(', ') : '';
          if (aTags < bTags) return sortConfig.direction === 'asc' ? -1 : 1;
          if (aTags > bTags) return sortConfig.direction === 'asc' ? 1 : -1;
          return 0;
        }

        let aValue = a[sortConfig.key];
        let bValue = b[sortConfig.key];
        
        // Handle nulls
        if (aValue === null || aValue === undefined) aValue = '';
        if (bValue === null || bValue === undefined) bValue = '';
        
        if (aValue < bValue) {
          return sortConfig.direction === 'asc' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'asc' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableItems;
  }, [filteredCustomers, sortConfig]);

  const SortIcon = ({ columnKey }) => {
    if (sortConfig.key !== columnKey) return <ArrowUpDown size={14} style={{ marginLeft: '4px', opacity: 0.5, display: 'inline-block', verticalAlign: 'middle' }} />;
    return sortConfig.direction === 'asc' ? 
      <ArrowUp size={14} style={{ marginLeft: '4px', color: '#FFD700', display: 'inline-block', verticalAlign: 'middle' }} /> : 
      <ArrowDown size={14} style={{ marginLeft: '4px', color: '#FFD700', display: 'inline-block', verticalAlign: 'middle' }} />;
  };

  const handleActionClick = async (action, item) => {
    if (action === '刪除客群') {
      const confirmResult = await Swal.fire({
        title: '確定刪除',
        text: `確定要刪除客群「${item}」嗎？\n此操作將移除該客群的所有資訊，並解除所有使用者的客群綁定。`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ff4d4d',
        cancelButtonColor: '#555',
        confirmButtonText: '確定刪除',
        cancelButtonText: '取消',
        background: '#1E1E1E',
        color: '#fff'
      });
      if (confirmResult.isConfirmed) {
        setIsProcessing(true);
        try {
          await api.delete(`/customers/groups/${encodeURIComponent(item)}`);
          showToast(`已成功刪除客群: ${item}`, 'success');
          if (filterContext.type === 'group' && filterContext.value === item) {
            setFilterContext({ type: 'all', value: '', description: '' });
          }
          setIsProcessing(false);
          console.log('Group deletion successful, refreshing...');
          await refreshAllData();
        } catch (error) {

          console.error(error);
          showToast('刪除客群失敗', 'error');
          setIsProcessing(false);
        }

      }
      return;
    }
    if (action === '刪除標籤') {
      const confirmResult = await Swal.fire({
        title: '確定刪除',
        text: `確定要刪除標籤「${item}」嗎？\n此操作將解除所有使用者的該標籤綁定。`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ff4d4d',
        cancelButtonColor: '#555',
        confirmButtonText: '確定刪除',
        cancelButtonText: '取消',
        background: '#1E1E1E',
        color: '#fff'
      });
      if (confirmResult.isConfirmed) {
        setIsProcessing(true);
        try {
          await api.delete(`/customers/tags/${encodeURIComponent(item)}`);
          showToast(`已成功刪除標籤: ${item}`, 'success');
          if (filterContext.type === 'tag' && filterContext.value === item) {
            setFilterContext({ type: 'all', value: '', description: '' });
          }
          setIsProcessing(false);
          console.log('Tag deletion successful, refreshing...');
          await refreshAllData();
        } catch (error) {

          console.error(error);
          showToast('刪除標籤失敗', 'error');
          setIsProcessing(false);
        }

      }
      return;
    }
    showToast(`${action}功能開發中: ${item}`, 'info');
  };

  const handleEditClick = (e, customer) => {
    e.stopPropagation();
    setEditingCustomer({
      user_id: customer.user_id,
      name: customer.name || '',
      phone: customer.phone === '未設定' ? '' : (customer.phone || ''),
      email: customer.email === '未設定' ? '' : (customer.email || '')
    });
    setIsEditModalOpen(true);
  };

  const handleSaveCustomer = async () => {
    if (!editingCustomer) return;
    setIsProcessing(true);
    try {
      await api.put(`/customers/${editingCustomer.user_id}`, {
        name: editingCustomer.name,
        phone: editingCustomer.phone,
        email: editingCustomer.email
      });
      setIsEditModalOpen(false);
      showToast('客戶資料更新成功', 'success');
      setEditingCustomer(null);
      await refreshAllData();
    } catch (err) {
      showToast('更新客戶資料失敗', 'error');
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const [editingSidebarField, setEditingSidebarField] = useState(null);
  const [sidebarEditValue, setSidebarEditValue] = useState('');

  const handleSidebarSave = async (field) => {
    if (!selectedCustomerForSidebar) return;
    
    const updateData = {
      name: field === 'name' ? sidebarEditValue : (selectedCustomerForSidebar.name || ''),
      phone: field === 'phone' ? sidebarEditValue : (selectedCustomerForSidebar.phone === '未設定' ? '' : (selectedCustomerForSidebar.phone || '')),
      email: field === 'email' ? sidebarEditValue : (selectedCustomerForSidebar.email === '未設定' ? '' : (selectedCustomerForSidebar.email || ''))
    };

    setIsProcessing(true);
    try {
      await api.put(`/customers/${selectedCustomerForSidebar.user_id}`, updateData);
      showToast('客戶資料更新成功', 'success');
      
      const newValue = sidebarEditValue || (field === 'name' ? '' : '未設定');
      setSelectedCustomerForSidebar(prev => ({ ...prev, [field]: newValue }));
      setCustomers(prev => prev.map(c => c.user_id === selectedCustomerForSidebar.user_id ? { ...c, [field]: newValue } : c));
      
      setEditingSidebarField(null);
    } catch (err) {
      showToast('更新客戶資料失敗', 'error');
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleOpenFilter = () => {
    if (tags.length === 0) fetchTags();
    setFilterDraft(advancedFilters);
    setIsFilterModalOpen(true);
  };
  
  const hasAdvancedFilter = advancedFilters.tags.length > 0 || advancedFilters.joinTime !== '全部時間' || advancedFilters.lastInteractionTime !== '全部時間' || advancedFilters.phone !== '全部' || advancedFilters.email !== '全部';

  const filteredGroups = useMemo(() => {
    if (!searchQuery) return groups;
    return groups.filter(g => g.group_name && g.group_name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [groups, searchQuery]);

  const filteredTags = useMemo(() => {
    if (!searchQuery) return tags;
    return tags.filter(t => t.tag_name && t.tag_name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [tags, searchQuery]);

  const handleExport = () => {
    if (sortedCustomers.length === 0) {
      showToast('目前沒有資料可以匯出', 'info');
      return;
    }

    const headers = ['客戶名稱', '最近互動時間', '聯絡電話', '電子信箱', '標籤', '目標客群'];
    
    const csvContent = [
      headers.join(','),
      ...sortedCustomers.map(c => {
        const name = `"${c.name || ''}"`;
        const lastInteraction = `"${c.last_interaction || ''}"`;
        const phone = `"${c.phone || ''}"`;
        const email = `"${c.email || ''}"`;
        const tag = `"${Array.isArray(c.tag) ? c.tag.join(';') : (c.tag || '')}"`;
        const group = `"${c.group_name || ''}"`;
        return [name, lastInteraction, phone, email, tag, group].join(',');
      })
    ].join('\n');

    // Add BOM for Excel UTF-8 compatibility
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `customer_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    showToast('資料匯出成功！', 'success');
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedUserIds(sortedCustomers.map(c => c.user_id));
    } else {
      setSelectedUserIds([]);
    }
  };

  const handleSelectUser = (userId) => {
    setSelectedUserIds(prev => 
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };

  const handleSaveToGroup = async () => {
    if (selectedUserIds.length === 0) return;
    const finalGroupName = groupForm.mode === 'existing' ? groupForm.groupName : groupForm.newGroupName;
    if (!finalGroupName.trim()) {
      showToast('請輸入或選擇客群名稱', 'error');
      return;
    }
    
    setIsProcessing(true);
    try {
      await api.post('/customers/groups', {
        group_name: finalGroupName,
        description: groupForm.mode === 'existing' ? (groups.find(g => g.group_name === finalGroupName)?.description || '') : groupForm.description,
        user_ids: selectedUserIds
      });
      setIsGroupModalOpen(false);
      showToast(`成功將 ${selectedUserIds.length} 名用戶加入客群: ${finalGroupName}`, 'success');
      setSelectedUserIds([]);
      await refreshAllData();
    } catch (err) {
      showToast('加入客群失敗', 'error');
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAddTagToGroup = async () => {
    const cleanTags = (tagInput || []).map(t => String(t).trim()).filter(Boolean);
    if (cleanTags.length === 0) return;
    const userIds = selectedUserIds.length > 0 ? selectedUserIds : filteredCustomers.map(u => u.user_id).filter(Boolean);
    if (userIds.length === 0) return;
    
    setIsProcessing(true);
    try {
      await api.post('/customers/tags/batch', {
        tag_names: cleanTags,
        user_ids: userIds
      });
      setIsTagModalOpen(false);
      showToast(`成功為 ${userIds.length} 名用戶加入標籤: ${cleanTags.join(', ')}`, 'success');
      setTagInput([]);
      setSelectedUserIds([]);
      await refreshAllData();
    } catch (err) {
      showToast('加入標籤失敗', 'error');
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSidebarAddTag = async () => {
    const addedTags = (sidebarTagInput || []).map(t => String(t).trim()).filter(Boolean);
    if (addedTags.length === 0 || !selectedCustomerForSidebar) return;
    setSidebarTagInput([]);
    try {
      await api.post('/customers/tags/batch', {
        tag_names: addedTags,
        user_ids: [selectedCustomerForSidebar.user_id]
      });
      showToast(`已新增標籤: ${addedTags.join(', ')}`, 'success');
      
      // 重新取得此用戶的最新詳情與來源 Meta
      try {
        const resp = await api.get(`/customers/${selectedCustomerForSidebar.user_id}/details`);
        setSidebarDetails({
          projects: resp.data.projects || [],
          rich_menu: resp.data.rich_menu || null,
          tags: resp.data.tags || [],
          loading: false
        });
      } catch (e) {
        console.error('Error refreshing sidebar details after add tag:', e);
      }
      
      await refreshAllData();
    } catch (err) {
      showToast('新增標籤失敗', 'error');
      console.error(err);
    }
  };

  const handleSidebarDeleteTag = async (tagName) => {
    if (!selectedCustomerForSidebar) return;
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
    try {
      await api.post('/trigger', {
        user: selectedCustomerForSidebar.user_id,
        message: `del_tag|${tagName}`,
        type: 'Sensor',
        api_index: 0
      });
      showToast(`標籤「${tagName}」正在刪除中...`, 'success');
      // 同步更新左側客戶目錄（tag 與 tag_objects）、右側欄選取客戶與詳情標籤
      const targetUserId = selectedCustomerForSidebar.user_id;
      setCustomers(custs => custs.map(c => {
        if (c.user_id !== targetUserId) return c;
        const nextTags = (Array.isArray(c.tag) ? c.tag : (c.tag ? [c.tag] : [])).filter(t => t !== tagName);
        const nextTagObjects = Array.isArray(c.tag_objects)
          ? c.tag_objects.filter(obj => obj.name !== tagName)
          : nextTags.map(t => ({ name: t, source_info: null }));
        return { ...c, tag: nextTags, tag_objects: nextTagObjects };
      }));
      setSelectedCustomerForSidebar(prev => {
        if (!prev || prev.user_id !== targetUserId) return prev;
        const nextTags = (Array.isArray(prev.tag) ? prev.tag : (prev.tag ? [prev.tag] : [])).filter(t => t !== tagName);
        const nextTagObjects = Array.isArray(prev.tag_objects)
          ? prev.tag_objects.filter(obj => obj.name !== tagName)
          : nextTags.map(t => ({ name: t, source_info: null }));
        return { ...prev, tag: nextTags, tag_objects: nextTagObjects };
      });
      setSidebarDetails(prev => ({
        ...prev,
        tags: Array.isArray(prev.tags) ? prev.tags.filter(obj => obj.name !== tagName) : []
      }));
    } catch (err) {
      showToast('刪除標籤失敗', 'error');
      console.error(err);
    }
  };

  const handleSidebarDeleteProject = async (projectId, projectName) => {
    if (!selectedCustomerForSidebar) return;
    const confirmResult = await Swal.fire({
      title: '確定退出',
      text: `確定要將此用戶退出自動旅程「${projectName}」嗎？`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ff4d4d',
      cancelButtonColor: '#555',
      confirmButtonText: '確定退出',
      cancelButtonText: '取消',
      background: '#1E1E1E',
      color: '#fff'
    });
    if (!confirmResult.isConfirmed) return;
    try {
      await api.delete(`/projects/${projectId}/users/${selectedCustomerForSidebar.user_id}`);
      showToast('已將用戶退出自動旅程', 'success');
      // Fetch details again to refresh
      const resp = await api.get(`/customers/${selectedCustomerForSidebar.user_id}/details`);
      const updatedProjects = resp.data.projects || [];
      setSidebarDetails(prev => ({ ...prev, projects: updatedProjects }));
      setCustomers(custs => custs.map(c => c.user_id === selectedCustomerForSidebar.user_id ? { ...c, projects: updatedProjects } : c));
    } catch (err) {
      showToast('退出自動旅程失敗', 'error');
      console.error(err);
    }
  };

  const handleSidebarDeleteRichMenu = async () => {
    if (!selectedCustomerForSidebar) return;
    const confirmResult = await Swal.fire({
      title: '確定解除',
      text: '確定要解除用戶的專屬圖文選單嗎？（將恢復為預設圖文選單）',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ff4d4d',
      cancelButtonColor: '#555',
      confirmButtonText: '確定解除',
      cancelButtonText: '取消',
      background: '#1E1E1E',
      color: '#fff'
    });
    if (!confirmResult.isConfirmed) return;
    try {
      await api.delete(`/customers/${selectedCustomerForSidebar.user_id}/richmenu`);
      showToast('已解除綁定圖文選單', 'success');
      // Update local state to reflect UI change
      setSidebarDetails(prev => ({ ...prev, rich_menu: null }));
      setCustomers(custs => custs.map(c => c.user_id === selectedCustomerForSidebar.user_id ? { ...c, rich_menu: null } : c));
    } catch (err) {
      showToast('解除圖文選單失敗', 'error');
      console.error(err);
    }
  };



  const fetchRichMenusAndProjects = async () => {
    try {
      const [rmRes, projRes] = await Promise.allSettled([
        api.get('/richmenu/metadata'),
        api.get('/projects')
      ]);
      if (rmRes.status === 'fulfilled') {
        const rms = Array.isArray(rmRes.value.data) ? rmRes.value.data : (rmRes.value.data?.richmenus || []);
        setAvailableRichMenus(rms);
        if (rms.length > 0 && !selectedBatchRichMenuId) {
          setSelectedBatchRichMenuId(rms[0].rich_menu_id || rms[0].id || '');
        }
      }
      if (projRes.status === 'fulfilled') {
        const projs = Array.isArray(projRes.value.data) ? projRes.value.data : [];
        setAvailableProjects(projs);
        if (projs.length > 0 && !selectedBatchProjectId) {
          setSelectedBatchProjectId(projs[0].project_id || projs[0].id || '');
        }
      }
    } catch (e) {
      console.error('Error fetching richmenus or projects:', e);
    }
  };

  const handleOpenBatchModal = (modalType) => {
    setOpenBatchMenu(null);
    if (selectedUserIds.length === 0) {
      showToast('請先在列表中勾選目標客戶', 'warning');
      return;
    }
    setActiveBatchModal(modalType);
    setBatchStatus('idle');
    setShowFailureDetails(false);
    if (modalType === 'richmenu' || modalType === 'journey') {
      fetchRichMenusAndProjects();
    }
  };

  const handleExecuteBatchOperation = async (actionType, payload = {}) => {
    if (selectedUserIds.length === 0) return;
    
    setBatchStatus('processing');
    try {
      const res = await api.post('/customers/batch-operation', {
        action_type: actionType,
        user_ids: selectedUserIds,
        payload
      });
      setBatchResultData(res.data);
      setBatchStatus('completed');
    } catch (err) {
      console.error("Batch operation error:", err);
      showToast(err.response?.data?.error || '批量操作執行失敗', 'error');
      setBatchStatus('idle');
      setActiveBatchModal(null);
    }
  };

  const handleFinishBatchModal = async () => {
    setActiveBatchModal(null);
    setBatchStatus('idle');
    setBatchResultData(null);
    setSelectedUserIds([]);
    await refreshAllData();
  };

  const handleSendGroupMessage = () => {
    let targetIds = selectedUserIds;
    if (!targetIds || targetIds.length === 0) {
      if (filteredCustomers.length > 0) {
        targetIds = filteredCustomers.map(c => c.user_id).filter(Boolean);
      }
    }
    const userIdsStr = (targetIds || []).join(',');
    if (!userIdsStr) {
      showToast('請先勾選欲發送訊息的客戶', 'warning');
      return;
    }
    navigate(`/oa/${oaId}/broadcast`, { 
      state: { 
        presetTarget: { 
          type: 'ids', 
          value: userIdsStr, 
          name: targetIds.length === selectedUserIds.length && selectedUserIds.length > 0
            ? `發送給已選擇的 ${selectedUserIds.length} 位客戶`
            : filterContext.type === 'group' ? `發送給客群：${filterContext.value}` : `發送給選定目標`,
          autoStep2: true 
        } 
      } 
    });
  };

  const renderCustomersTable = () => (
    <div style={{ backgroundColor: '#222', borderRadius: '12px', overflow: 'hidden', border: '1px solid #333' }}>
      <div style={{ overflowX: 'auto', maxHeight: 'calc(100vh - 280px)', overflowY: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', color: '#fff' }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
            <tr style={{ backgroundColor: '#2A2A2A', borderBottom: '1px solid #444' }}>
              <th style={{ padding: '16px', width: '40px' }}>
                <input 
                  type="checkbox" 
                  checked={selectedUserIds.length > 0 && selectedUserIds.length === sortedCustomers.length}
                  onChange={handleSelectAll}
                  style={{ cursor: 'pointer', transform: 'scale(1.2)' }}
                />
              </th>
              <th onClick={() => handleSort('name')} style={{ padding: '16px', fontWeight: '500', color: '#888', cursor: 'pointer', userSelect: 'none' }}>
                客戶名稱 <SortIcon columnKey="name" />
              </th>
              <th onClick={() => handleSort('last_interaction')} style={{ padding: '16px', fontWeight: '500', color: '#888', cursor: 'pointer', userSelect: 'none' }}>
                最近互動時間 <SortIcon columnKey="last_interaction" />
              </th>
              <th style={{ padding: '16px', fontWeight: '500', color: '#888' }}>
                聯絡資訊
              </th>
              <th onClick={() => handleSort('tag')} style={{ padding: '16px', fontWeight: '500', color: '#888', cursor: 'pointer', userSelect: 'none' }}>
                標籤 <SortIcon columnKey="tag" />
              </th>
              <th onClick={() => handleSort('group_name')} style={{ padding: '16px', fontWeight: '500', color: '#888', cursor: 'pointer', userSelect: 'none' }}>
                客群 <SortIcon columnKey="group_name" />
              </th>
              <th style={{ padding: '16px', fontWeight: '500', color: '#888' }}>
                自動旅程
              </th>
              <th style={{ padding: '16px', fontWeight: '500', color: '#888' }}>
                圖文選單
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan="8" style={{ padding: '32px', textAlign: 'center', color: '#888' }}>載入中...</td>
              </tr>
            ) : sortedCustomers.length === 0 ? (
              <tr>
                <td colSpan="8" style={{ padding: '32px', textAlign: 'center', color: '#888' }}>無客戶資料</td>
              </tr>
            ) : (
              sortedCustomers.map((c, idx) => (
                <tr 
                  key={idx} 
                  onClick={(e) => { e.stopPropagation(); setSelectedCustomerForSidebar(c); }}
                  style={{ cursor: 'pointer', borderBottom: '1px solid #333', transition: 'background-color 0.2s', backgroundColor: selectedUserIds.includes(c.user_id) ? 'rgba(255, 215, 0, 0.05)' : 'transparent' }} 
                  onMouseEnter={e => {if(!selectedUserIds.includes(c.user_id)) e.currentTarget.style.backgroundColor = '#2A2A2A'}} 
                  onMouseLeave={e => {if(!selectedUserIds.includes(c.user_id)) e.currentTarget.style.backgroundColor = 'transparent'}}
                >
                  <td style={{ padding: '16px' }}>
                    <input 
                      type="checkbox" 
                      checked={selectedUserIds.includes(c.user_id)}
                      onChange={(e) => { e.stopPropagation(); handleSelectUser(c.user_id); }}
                      style={{ cursor: 'pointer', transform: 'scale(1.2)' }}
                    />
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <UserAvatar userId={c.user_id} picUrl={c.pic} size={40} />
                      <div style={{ display: 'flex', alignItems: 'center' }}>
                        <div style={{ fontWeight: '500', fontSize: '15px', whiteSpace: 'nowrap' }}>{c.name || '未命名用戶'}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '16px', color: '#ccc' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={14} color="#888" />
                      {c.last_interaction || '無互動紀錄'}
                    </div>
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ fontSize: '13px', color: '#ccc', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Phone size={12} color="#888" />{c.phone || '未設定'}</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><Mail size={12} color="#888" />{c.email || '未設定'}</span>
                    </div>
                  </td>
                  <td style={{ padding: '16px' }}>
                    {Array.isArray(c.tag_objects) && c.tag_objects.length > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {c.tag_objects.map((tagObj, i) => (
                          <div key={i} style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 8px', borderRadius: '16px', backgroundColor: '#333', fontSize: '12px', border: '1px solid #444', color: '#FFD700' }}>
                            <Tag size={12} style={{ marginRight: '4px' }} />
                            {tagObj.name}
                            <Tooltip title={renderSourceTooltip(tagObj.source_info)} arrow placement="top">
                              <span style={{ display: 'inline-flex', alignItems: 'center', marginLeft: '4px' }}>
                                <Info size={13} style={{ cursor: 'pointer', color: '#FFD700' }} />
                              </span>
                            </Tooltip>
                          </div>
                        ))}
                      </div>
                    ) : Array.isArray(c.tag) && c.tag.length > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {c.tag.map((t, i) => (
                          <div key={i} style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 8px', borderRadius: '16px', backgroundColor: '#333', fontSize: '12px', border: '1px solid #444', color: '#FFD700' }}>
                            <Tag size={12} style={{ marginRight: '4px' }} />
                            {typeof t === 'object' ? t.name : t}
                            <Tooltip title={renderSourceTooltip(typeof t === 'object' ? t.source_info : null)} arrow placement="top">
                              <span style={{ display: 'inline-flex', alignItems: 'center', marginLeft: '4px' }}>
                                <Info size={13} style={{ cursor: 'pointer', color: '#FFD700' }} />
                              </span>
                            </Tooltip>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span style={{ color: '#666', fontSize: '13px' }}>無標籤</span>
                    )}
                  </td>
                  <td style={{ padding: '16px' }}>
                    {Array.isArray(c.group_name) && c.group_name.length > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {c.group_name.map((g, i) => (
                          <div key={i} style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 8px', borderRadius: '16px', backgroundColor: '#FFD700', color: '#000', fontSize: '12px', fontWeight: 'bold' }}>
                            <Users size={12} style={{ marginRight: '4px' }} />
                            {g}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span style={{ color: '#666', fontSize: '13px' }}>未規劃</span>
                    )}
                  </td>
                  <td style={{ padding: '16px' }}>
                    {Array.isArray(c.projects) && c.projects.length > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                        {c.projects.map((p, i) => (
                          <span key={i} style={{ 
                            display: 'inline-flex', alignItems: 'center',
                            backgroundColor: p.status === 'active' ? 'rgba(0,200,0,0.1)' : p.status === 'completed' ? 'rgba(33,150,243,0.1)' : 'rgba(255,255,255,0.1)', 
                            color: p.status === 'active' ? '#00c800' : p.status === 'completed' ? '#2196F3' : '#ccc', 
                            padding: '2px 8px', 
                            borderRadius: '4px', 
                            fontSize: '12px', 
                            border: `1px solid ${p.status === 'active' ? 'rgba(0,200,0,0.4)' : p.status === 'completed' ? 'rgba(33,150,243,0.4)' : 'rgba(255,255,255,0.4)'}`
                          }}>
                            {p.project_name || p.name}{p.status === 'completed' ? ' (已完成)' : ''}
                            <Tooltip title={renderSourceTooltip(p.source_info)} arrow placement="top">
                              <span style={{ display: 'inline-flex', alignItems: 'center', marginLeft: '4px' }}>
                                <Info size={13} style={{ cursor: 'pointer', color: p.status === 'active' ? '#00c800' : '#aaa' }} />
                              </span>
                            </Tooltip>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span style={{ color: '#666', fontSize: '13px' }}>無</span>
                    )}
                  </td>
                  <td style={{ padding: '16px' }}>
                    {c.rich_menu ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', color: '#FFD700', fontSize: '13px' }}>
                        {c.rich_menu.name}
                        <Tooltip title={renderSourceTooltip(c.rich_menu.source_info)} arrow placement="top">
                          <span style={{ display: 'inline-flex', alignItems: 'center', marginLeft: '4px' }}>
                            <Info size={13} style={{ cursor: 'pointer', color: '#FFD700' }} />
                          </span>
                        </Tooltip>
                      </span>
                    ) : (
                      <span style={{ color: '#666', fontSize: '13px' }}>預設選單</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderGroupsTable = () => (
    <div style={{ backgroundColor: '#222', borderRadius: '12px', overflow: 'hidden', border: '1px solid #333' }}>
      <div style={{ overflowX: 'auto', maxHeight: 'calc(100vh - 280px)', overflowY: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', color: '#fff' }}>
        <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
          <tr style={{ backgroundColor: '#2A2A2A', borderBottom: '1px solid #444' }}>
            <th style={{ padding: '16px', fontWeight: '500', color: '#888' }}>客群名稱</th>
            <th style={{ padding: '16px', fontWeight: '500', color: '#888' }}>人數</th>
            <th style={{ padding: '16px', fontWeight: '500', color: '#888', textAlign: 'right' }}>操作</th>
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan="3" style={{ padding: '32px', textAlign: 'center', color: '#888' }}>載入中...</td>
            </tr>
          ) : filteredGroups.length === 0 ? (
            <tr>
              <td colSpan="3" style={{ padding: '32px', textAlign: 'center', color: '#888' }}>無客群資料</td>
            </tr>
          ) : (
            filteredGroups.map((g, idx) => (
              <tr key={idx} style={{ borderBottom: '1px solid #333' }}>
                <td style={{ padding: '16px', fontWeight: '500', cursor: 'pointer' }} onClick={() => handleView('group', g.group_name, g.description)}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Users size={16} className="text-yellow" />
                    <span style={{ transition: 'color 0.2s' }} onMouseEnter={e => e.currentTarget.style.color = '#FFD700'} onMouseLeave={e => e.currentTarget.style.color = 'inherit'}>
                      {g.group_name}
                    </span>
                  </div>
                  {g.description && <div style={{ fontSize: '12px', color: '#888', marginTop: '4px', marginLeft: '24px' }}>{g.description}</div>}
                </td>
                <td style={{ padding: '16px', color: '#ccc' }}>{g.member_count} 人</td>
                <td style={{ padding: '16px', textAlign: 'right' }}>
                  <button onClick={() => handleView('group', g.group_name, g.description)} style={{ padding: '6px 12px', backgroundColor: '#333', border: '1px solid #555', color: 'white', borderRadius: '4px', cursor: 'pointer', fontSize: '13px', marginRight: '8px' }}>
                    查看
                  </button>
                  <button onClick={() => handleActionClick('刪除客群', g.group_name)} style={{ padding: '6px 12px', backgroundColor: 'rgba(239, 68, 68, 0.2)', border: '1px solid rgba(239, 68, 68, 0.5)', color: '#ef4444', borderRadius: '4px', cursor: 'pointer', fontSize: '13px' }}>
                    刪除
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      </div>
    </div>
  );

  const renderTagsTable = () => (
    <div style={{ overflowX: 'auto', maxHeight: 'calc(100vh - 280px)', overflowY: 'auto', backgroundColor: '#222', borderRadius: '12px', border: '1px solid #333' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', color: '#fff' }}>
        <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
          <tr style={{ backgroundColor: '#2A2A2A', borderBottom: '1px solid #444' }}>
            <th style={{ padding: '16px', fontWeight: '500', color: '#888' }}>標籤名稱</th>
            <th style={{ padding: '16px', fontWeight: '500', color: '#888' }}>標記人數</th>
            <th style={{ padding: '16px', fontWeight: '500', color: '#888', textAlign: 'right' }}>操作</th>
          </tr>
        </thead>
        <tbody>
          {isLoading ? (
            <tr>
              <td colSpan="3" style={{ padding: '32px', textAlign: 'center', color: '#888' }}>載入中...</td>
            </tr>
          ) : filteredTags.length === 0 ? (
            <tr>
              <td colSpan="3" style={{ padding: '32px', textAlign: 'center', color: '#888' }}>無標籤資料</td>
            </tr>
          ) : (
            filteredTags.map((t, idx) => (
              <tr key={idx} style={{ borderBottom: '1px solid #333' }}>
                <td style={{ padding: '16px', fontWeight: '500', cursor: 'pointer' }} onClick={() => handleView('tag', t.tag_name)}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Tag size={16} style={{ color: '#FFD700' }} />
                    <span style={{ transition: 'color 0.2s' }} onMouseEnter={e => e.currentTarget.style.color = '#FFD700'} onMouseLeave={e => e.currentTarget.style.color = 'inherit'}>
                      {t.tag_name}
                    </span>
                  </div>
                </td>
                <td style={{ padding: '16px', color: '#ccc' }}>{t.member_count} 人</td>
                <td style={{ padding: '16px', textAlign: 'right' }}>
                  <button onClick={() => handleView('tag', t.tag_name)} style={{ padding: '6px 12px', backgroundColor: '#333', border: '1px solid #555', color: 'white', borderRadius: '4px', cursor: 'pointer', fontSize: '13px', marginRight: '8px' }}>
                    查看
                  </button>
                  <button onClick={() => handleActionClick('刪除標籤', t.tag_name)} style={{ padding: '6px 12px', backgroundColor: 'rgba(239, 68, 68, 0.2)', border: '1px solid rgba(239, 68, 68, 0.5)', color: '#ef4444', borderRadius: '4px', cursor: 'pointer', fontSize: '13px' }}>
                    刪除
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', color: '#fff', minHeight: '100vh' }} onClick={() => setSelectedCustomerForSidebar(null)}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 'bold', margin: 0, display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Users size={28} className="text-yellow" />
          客戶中心
        </h1>
        <div style={{ display: 'flex', gap: '12px' }}>
          {activeTab === 'customers' && (
            <button onClick={handleExport} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', backgroundColor: '#333', color: 'white', border: '1px solid #444', borderRadius: '8px', cursor: 'pointer', fontSize: '14px' }}>
              <Download size={16} /> 匯出資料
            </button>
          )}
          {activeTab === 'groups' && (
            <button onClick={() => { 
                setActiveTab('customers'); 
                showToast('請先在列表左側勾選您要加入客群的用戶', 'info'); 
              }} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', backgroundColor: '#FFD700', color: '#000', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 'bold' }}>
              <UserPlus size={16} /> 新增客群
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '20px', marginBottom: '24px', borderBottom: '1px solid #333' }}>
        {['customers', 'groups', 'tags'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: '12px 16px',
              backgroundColor: 'transparent',
              border: 'none',
              borderBottom: activeTab === tab ? '2px solid #FFD700' : '2px solid transparent',
              color: activeTab === tab ? '#FFD700' : '#888',
              cursor: 'pointer',
              fontSize: '15px',
              fontWeight: activeTab === tab ? 'bold' : 'normal',
              transition: 'all 0.2s'
            }}
          >
            {tab === 'customers' ? '客戶資訊' : tab === 'groups' ? '目標客群' : '標籤管理'}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: '16px', marginBottom: '24px' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <Search size={18} color="#888" style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={activeTab === 'customers' ? "搜尋客戶名稱、電話、信箱或標籤..." : activeTab === 'groups' ? "搜尋客群名稱..." : "搜尋標籤名稱..."}
            style={{ width: '100%', padding: '12px 16px 12px 48px', backgroundColor: '#222', border: '1px solid #333', borderRadius: '8px', color: 'white', fontSize: '14px', outline: 'none' }}
          />
        </div>
        <button onClick={handleOpenFilter} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', backgroundColor: hasAdvancedFilter ? 'rgba(255, 215, 0, 0.1)' : '#222', color: hasAdvancedFilter ? '#FFD700' : 'white', border: hasAdvancedFilter ? '1px solid #FFD700' : '1px solid #333', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', transition: 'all 0.2s' }}>
          <Filter size={16} /> 篩選條件 {hasAdvancedFilter && <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#FFD700' }}></div>}
        </button>
      </div>

      {filterContext.type && activeTab === 'customers' && (
        filterContext.type === 'group' ? (
          <div style={{ backgroundColor: '#2a2a2a', padding: '20px', borderRadius: '12px', marginBottom: '20px', border: '1px solid #444', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
             <div>
                <h2 style={{ margin: 0, color: '#FFD700', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '20px' }}><Users size={20} /> {filterContext.value}</h2>
                {filterContext.description && <p style={{ margin: '8px 0 0 0', color: '#ccc', fontSize: '14px' }}>{filterContext.description}</p>}
                <p style={{ margin: '4px 0 0 0', color: '#888', fontSize: '13px' }}>共 {filteredCustomers.length} 名用戶 {selectedUserIds.length > 0 && <span style={{ color: '#FFD700', marginLeft: '8px', fontWeight: 'bold' }}>（已勾選 {selectedUserIds.length} 位）</span>}</p>
             </div>
             <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                 <button onClick={() => {
                   if (selectedUserIds.length === 0) {
                     showToast('請先在列表中勾選目標客戶', 'warning');
                     return;
                   }
                   setIsTagModalOpen(true);
                 }} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', backgroundColor: '#333', color: 'white', border: '1px solid #555', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', transition: 'all 0.2s' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='#444'} onMouseLeave={e => e.currentTarget.style.backgroundColor='#333'}><Tag size={16} /> 上標籤</button>

                 <button onClick={handleSendGroupMessage} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', backgroundColor: '#FFD700', color: '#000', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', fontWeight: 'bold', transition: 'all 0.2s' }} onMouseEnter={e => e.currentTarget.style.transform='scale(1.02)'} onMouseLeave={e => e.currentTarget.style.transform='scale(1)'}><MessageSquare size={16} /> 發訊息</button>

                 <div style={{ position: 'relative' }}>
                   <button onClick={() => setOpenBatchMenu(prev => prev === 'top' ? null : 'top')} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 16px', backgroundColor: '#222', color: '#fff', border: '1px solid #555', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', transition: 'all 0.2s' }}>
                     更多批量操作 <ChevronDown size={16} />
                   </button>
                   {openBatchMenu === 'top' && (
                     <div style={{ position: 'absolute', top: '100%', right: 0, marginTop: '6px', backgroundColor: '#2a2a2a', border: '1px solid #444', borderRadius: '8px', boxShadow: '0 4px 15px rgba(0,0,0,0.5)', zIndex: 100, minWidth: '180px', overflow: 'hidden' }}>
                       <div onClick={() => handleOpenBatchModal('remove_tags')} style={{ padding: '10px 16px', cursor: 'pointer', color: '#fff', fontSize: '14px', borderBottom: '1px solid #333' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='#333'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>移除標籤</div>
                       <div onClick={() => handleOpenBatchModal('richmenu')} style={{ padding: '10px 16px', cursor: 'pointer', color: '#fff', fontSize: '14px', borderBottom: '1px solid #333' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='#333'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>套用圖文選單 / 解除連結</div>
                       <div onClick={() => handleOpenBatchModal('journey')} style={{ padding: '10px 16px', cursor: 'pointer', color: '#fff', fontSize: '14px' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='#333'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>加入 / 停止自動旅程</div>
                     </div>
                   )}
                 </div>

                 <div style={{ width: '1px', height: '24px', backgroundColor: '#555', margin: '0 4px' }}></div>
                 <button onClick={() => { setFilterContext({ type: null, value: null }); setOpenBatchMenu(null); }} style={{ background: 'transparent', border: 'none', color: '#888', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '14px' }} onMouseEnter={e => e.currentTarget.style.color='#fff'} onMouseLeave={e => e.currentTarget.style.color='#888'}>
                   <X size={16} /> 返回
                 </button>
             </div>
          </div>
        ) : (
          <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', backgroundColor: 'rgba(255, 215, 0, 0.1)', border: '1px solid rgba(255, 215, 0, 0.3)', borderRadius: '8px' }}>
            <span style={{ color: '#FFD700', fontWeight: 'bold' }}>
              過濾中：標籤 = {filterContext.value}
            </span>
            <button onClick={() => setFilterContext({ type: null, value: null })} style={{ background: 'transparent', border: 'none', color: '#FFD700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <X size={16} /> 取消過濾
            </button>
          </div>
        )
      )}

      {activeTab === 'customers' && renderCustomersTable()}
      {activeTab === 'groups' && renderGroupsTable()}
      {activeTab === 'tags' && renderTagsTable()}

      {/* Filter Modal */}
      {isFilterModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ backgroundColor: '#fff', color: '#333', width: '500px', borderRadius: '12px', padding: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 'bold' }}>篩選客戶</h2>
                <div style={{ color: '#666', fontSize: '13px', marginTop: '4px' }}>設定篩選條件以找到目標客戶</div>
              </div>
              <X size={20} color="#666" style={{ cursor: 'pointer' }} onClick={() => setIsFilterModalOpen(false)} />
            </div>
            
            <div style={{ marginBottom: '20px' }}>
              <div style={{ fontSize: '14px', fontWeight: '500', marginBottom: '8px' }}>標籤篩選</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', maxHeight: '120px', overflowY: 'auto', padding: '4px 0' }}>
                {tags.map(t => (
                  <div 
                    key={t.tag_name}
                    onClick={() => {
                      const newTags = filterDraft.tags.includes(t.tag_name) 
                        ? filterDraft.tags.filter(tg => tg !== t.tag_name) 
                        : [...filterDraft.tags, t.tag_name];
                      setFilterDraft({...filterDraft, tags: newTags});
                    }}
                    style={{ 
                      padding: '6px 12px', 
                      borderRadius: '20px', 
                      border: filterDraft.tags.includes(t.tag_name) ? '1px solid #111' : '1px solid #eee',
                      backgroundColor: filterDraft.tags.includes(t.tag_name) ? '#111' : '#fff',
                      color: filterDraft.tags.includes(t.tag_name) ? '#fff' : '#333',
                      fontSize: '13px',
                      cursor: 'pointer',
                      transition: 'all 0.2s'
                    }}
                  >
                    {t.tag_name}
                  </div>
                ))}
                {tags.length === 0 && <span style={{ color: '#999', fontSize: '13px' }}>尚無標籤資料</span>}
              </div>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <div style={{ fontSize: '14px', fontWeight: '500', marginBottom: '8px' }}>加入時間</div>
              <select 
                value={filterDraft.joinTime} 
                onChange={(e) => setFilterDraft({...filterDraft, joinTime: e.target.value})}
                style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ddd', backgroundColor: '#f9f9f9', outline: 'none' }}
              >
                <option value="全部時間">全部時間</option>
                <option value="最近7天">最近7天</option>
                <option value="最近30天">最近30天</option>
                <option value="最近90天">最近90天</option>
                <option value="最近一年">最近一年</option>
              </select>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <div style={{ fontSize: '14px', fontWeight: '500', marginBottom: '8px' }}>最近互動時間</div>
              <select 
                value={filterDraft.lastInteractionTime} 
                onChange={(e) => setFilterDraft({...filterDraft, lastInteractionTime: e.target.value})}
                style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ddd', backgroundColor: '#f9f9f9', outline: 'none' }}
              >
                <option value="全部時間">全部時間</option>
                <option value="24小時內">24小時內</option>
                <option value="最近7天">最近7天</option>
                <option value="最近30天">最近30天</option>
                <option value="最近90天">最近90天</option>
                <option value="超過90天">超過90天</option>
              </select>
            </div>

            <div style={{ display: 'flex', gap: '16px', marginBottom: '24px' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '14px', fontWeight: '500', marginBottom: '8px' }}>是否有手機</div>
                <select 
                  value={filterDraft.phone} 
                  onChange={(e) => setFilterDraft({...filterDraft, phone: e.target.value})}
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ddd', backgroundColor: '#f9f9f9', outline: 'none' }}
                >
                  <option value="全部">全部</option>
                  <option value="是">是</option>
                  <option value="否">否</option>
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '14px', fontWeight: '500', marginBottom: '8px' }}>是否有 Email</div>
                <select 
                  value={filterDraft.email} 
                  onChange={(e) => setFilterDraft({...filterDraft, email: e.target.value})}
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #ddd', backgroundColor: '#f9f9f9', outline: 'none' }}
                >
                  <option value="全部">全部</option>
                  <option value="是">是</option>
                  <option value="否">否</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button 
                onClick={() => setFilterDraft({ tags: [], joinTime: '全部時間', lastInteractionTime: '全部時間', phone: '全部', email: '全部' })}
                style={{ padding: '10px 20px', backgroundColor: '#fff', border: '1px solid #ddd', borderRadius: '8px', cursor: 'pointer', fontWeight: '500' }}
              >
                清除條件
              </button>
              <button 
                onClick={() => {
                  setAdvancedFilters(filterDraft);
                  setIsFilterModalOpen(false);
                }}
                style={{ padding: '10px 20px', backgroundColor: '#0a0a0a', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '500' }}
              >
                套用條件
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Group Modal */}
      {isGroupModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ backgroundColor: '#222', color: '#fff', width: '400px', borderRadius: '12px', padding: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)', border: '1px solid #333' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}><Users size={20} className="text-yellow" /> 加入客戶群</h2>
              <X size={20} color="#888" style={{ cursor: 'pointer' }} onClick={() => setIsGroupModalOpen(false)} />
            </div>

            <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
              <button 
                onClick={() => setGroupForm({...groupForm, mode: 'existing'})} 
                style={{ flex: 1, padding: '8px', backgroundColor: groupForm.mode === 'existing' ? '#FFD700' : '#333', color: groupForm.mode === 'existing' ? '#000' : '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
              >現有客群</button>
              <button 
                onClick={() => setGroupForm({...groupForm, mode: 'new'})} 
                style={{ flex: 1, padding: '8px', backgroundColor: groupForm.mode === 'new' ? '#FFD700' : '#333', color: groupForm.mode === 'new' ? '#000' : '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
              >建立新客群</button>
            </div>

            {groupForm.mode === 'existing' ? (
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', marginBottom: '8px', color: '#ccc', fontSize: '14px' }}>選擇客群</label>
                <select 
                  value={groupForm.groupName} 
                  onChange={(e) => setGroupForm({...groupForm, groupName: e.target.value})}
                  style={{ width: '100%', padding: '10px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '6px', outline: 'none' }}
                >
                  <option value="">請選擇客群...</option>
                  {groups.map(g => <option key={g.group_name} value={g.group_name}>{g.group_name}</option>)}
                </select>
              </div>
            ) : (
              <>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', marginBottom: '8px', color: '#ccc', fontSize: '14px' }}>新客群名稱</label>
                  <input 
                    type="text" 
                    value={groupForm.newGroupName} 
                    onChange={(e) => setGroupForm({...groupForm, newGroupName: e.target.value})}
                    placeholder="輸入客群名稱..."
                    style={{ width: '100%', padding: '10px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '6px', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', marginBottom: '8px', color: '#ccc', fontSize: '14px' }}>客群描述 (選填)</label>
                  <textarea 
                    value={groupForm.description} 
                    onChange={(e) => setGroupForm({...groupForm, description: e.target.value})}
                    placeholder="輸入客群描述..."
                    rows={3}
                    style={{ width: '100%', padding: '10px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '6px', outline: 'none', resize: 'none', boxSizing: 'border-box' }}
                  />
                </div>
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button onClick={() => setIsGroupModalOpen(false)} style={{ padding: '8px 16px', backgroundColor: 'transparent', color: '#ccc', border: '1px solid #555', borderRadius: '6px', cursor: 'pointer' }}>取消</button>
              <button onClick={handleSaveToGroup} disabled={isProcessing} style={{ padding: '8px 16px', backgroundColor: '#FFD700', color: '#000', border: 'none', borderRadius: '6px', cursor: isProcessing ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}>
                {isProcessing ? '儲存中...' : '儲存並加入'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tag Modal */}
      {isTagModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ backgroundColor: '#222', color: '#fff', width: '400px', borderRadius: '12px', padding: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)', border: '1px solid #333' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}><Tag size={20} className="text-yellow" /> 批次上標籤</h2>
              <X size={20} color="#888" style={{ cursor: 'pointer' }} onClick={() => setIsTagModalOpen(false)} />
            </div>
            
            <p style={{ color: '#ccc', fontSize: '14px', marginBottom: '16px' }}>將為客群「{filterContext.value}」中的 {filteredCustomers.length} 名用戶統一加上標籤：</p>

            <div style={{ marginBottom: '24px' }}>
              <TagInput
                tags={tagInput}
                onChange={setTagInput}
                placeholder="選擇或輸入標籤後按 Enter"
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button onClick={() => setIsTagModalOpen(false)} style={{ padding: '8px 16px', backgroundColor: 'transparent', color: '#ccc', border: '1px solid #555', borderRadius: '6px', cursor: 'pointer' }}>取消</button>
              <button onClick={handleAddTagToGroup} disabled={isProcessing || !tagInput || tagInput.length === 0} style={{ padding: '8px 16px', backgroundColor: '#FFD700', color: '#000', border: 'none', borderRadius: '6px', cursor: (isProcessing || !tagInput || tagInput.length === 0) ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}>
                {isProcessing ? '處理中...' : '確定新增'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {isEditModalOpen && editingCustomer && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ backgroundColor: '#222', color: '#fff', width: '400px', borderRadius: '12px', padding: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)', border: '1px solid #333' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}>編輯客戶資訊</h2>
              <X size={20} color="#888" style={{ cursor: 'pointer' }} onClick={() => { setIsEditModalOpen(false); setEditingCustomer(null); }} />
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '8px', color: '#ccc', fontSize: '14px' }}>名稱</label>
              <input 
                type="text" 
                value={editingCustomer.name} 
                onChange={(e) => setEditingCustomer({...editingCustomer, name: e.target.value})}
                placeholder="輸入名稱..."
                style={{ width: '100%', padding: '10px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '6px', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', marginBottom: '8px', color: '#ccc', fontSize: '14px' }}>手機</label>
              <input 
                type="text" 
                value={editingCustomer.phone} 
                onChange={(e) => setEditingCustomer({...editingCustomer, phone: e.target.value})}
                placeholder="輸入手機號碼..."
                style={{ width: '100%', padding: '10px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '6px', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', marginBottom: '8px', color: '#ccc', fontSize: '14px' }}>電子信箱</label>
              <input 
                type="email" 
                value={editingCustomer.email} 
                onChange={(e) => setEditingCustomer({...editingCustomer, email: e.target.value})}
                placeholder="輸入電子信箱..."
                style={{ width: '100%', padding: '10px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '6px', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button onClick={() => { setIsEditModalOpen(false); setEditingCustomer(null); }} style={{ padding: '8px 16px', backgroundColor: 'transparent', color: '#ccc', border: '1px solid #555', borderRadius: '6px', cursor: 'pointer' }}>取消</button>
              <button onClick={handleSaveCustomer} disabled={isProcessing} style={{ padding: '8px 16px', backgroundColor: '#FFD700', color: '#000', border: 'none', borderRadius: '6px', cursor: isProcessing ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}>
                {isProcessing ? '儲存中...' : '儲存'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Action Bar */}
      {selectedUserIds.length > 0 && activeTab === 'customers' && (
        <div style={{ position: 'fixed', bottom: '30px', left: '50%', transform: 'translateX(-50%)', backgroundColor: '#FFD700', color: '#000', padding: '10px 24px', borderRadius: '30px', boxShadow: '0 10px 25px rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', gap: '16px', zIndex: 100 }}>
          <div style={{ fontWeight: 'bold', fontSize: '15px' }}>已選擇 {selectedUserIds.length} 名用戶</div>
          <div style={{ width: '1px', height: '20px', backgroundColor: 'rgba(0,0,0,0.2)' }}></div>
          <button onClick={() => setIsTagModalOpen(true)} style={{ background: 'transparent', border: 'none', color: '#000', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '14px' }}>
            <Tag size={16} /> 上標籤
          </button>
          <button onClick={handleSendGroupMessage} style={{ background: 'transparent', border: 'none', color: '#000', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '14px' }}>
            <MessageSquare size={16} /> 發訊息
          </button>
          <button onClick={() => setIsGroupModalOpen(true)} style={{ background: 'transparent', border: 'none', color: '#000', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '14px' }}>
            <Plus size={16} /> 加入客群
          </button>
          <div style={{ position: 'relative' }}>
            <button onClick={() => setOpenBatchMenu(prev => prev === 'bottom' ? null : 'bottom')} style={{ background: 'rgba(0,0,0,0.1)', border: 'none', color: '#000', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '13px', padding: '6px 12px', borderRadius: '15px' }}>
              更多批量操作 <ChevronDown size={14} />
            </button>
            {openBatchMenu === 'bottom' && (
              <div style={{ position: 'absolute', bottom: '100%', right: 0, marginBottom: '8px', backgroundColor: '#2a2a2a', border: '1px solid #444', borderRadius: '8px', boxShadow: '0 4px 15px rgba(0,0,0,0.5)', zIndex: 120, minWidth: '180px', overflow: 'hidden' }}>
                <div onClick={() => handleOpenBatchModal('remove_tags')} style={{ padding: '10px 16px', cursor: 'pointer', color: '#fff', fontSize: '13px', borderBottom: '1px solid #333' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='#333'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>移除標籤</div>
                <div onClick={() => handleOpenBatchModal('richmenu')} style={{ padding: '10px 16px', cursor: 'pointer', color: '#fff', fontSize: '13px', borderBottom: '1px solid #333' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='#333'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>套用圖文選單 / 解除連結</div>
                <div onClick={() => handleOpenBatchModal('journey')} style={{ padding: '10px 16px', cursor: 'pointer', color: '#fff', fontSize: '13px' }} onMouseEnter={e => e.currentTarget.style.backgroundColor='#333'} onMouseLeave={e => e.currentTarget.style.backgroundColor='transparent'}>加入 / 停止自動旅程</div>
              </div>
            )}
          </div>
          <button onClick={() => { setSelectedUserIds([]); setOpenBatchMenu(null); }} style={{ background: 'transparent', border: 'none', color: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '13px' }}>
            取消選取
          </button>
        </div>
      )}

      {/* Customer Detail Sidebar */}
      <div style={{
        position: 'fixed', top: 0, right: selectedCustomerForSidebar ? 0 : '-400px', width: '400px', height: '100vh',
        backgroundColor: '#1a1a1a', borderLeft: '1px solid #333', boxShadow: '-5px 0 25px rgba(0,0,0,0.5)',
        transition: 'right 0.3s ease-in-out', zIndex: 1050, display: 'flex', flexDirection: 'column'
      }} onClick={(e) => e.stopPropagation()}>
        {selectedCustomerForSidebar && (
          <>
            <div style={{ padding: '24px', borderBottom: '1px solid #333', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <UserAvatar userId={selectedCustomerForSidebar.user_id} picUrl={selectedCustomerForSidebar.pic} size={40} />
                {editingSidebarField === 'name' ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, marginRight: '16px' }}>
                    <input 
                      autoFocus
                      type="text" 
                      value={sidebarEditValue} 
                      onChange={(e) => setSidebarEditValue(e.target.value)}
                      style={{ flex: 1, padding: '4px 8px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '4px', outline: 'none', fontSize: '16px' }}
                    />
                    <button onClick={() => handleSidebarSave('name')} style={{ padding: '4px', background: '#FFD700', border: 'none', borderRadius: '4px', cursor: 'pointer', color: '#000', display: 'flex', alignItems: 'center' }}><Check size={16} /></button>
                    <button onClick={() => setEditingSidebarField(null)} style={{ padding: '4px', background: '#333', border: 'none', borderRadius: '4px', cursor: 'pointer', color: '#fff', display: 'flex', alignItems: 'center' }}><X size={16} /></button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selectedCustomerForSidebar.name || '未命名用戶'}</span>
                    <Edit2 size={16} color="#888" style={{ cursor: 'pointer', flexShrink: 0 }} onClick={() => { setEditingSidebarField('name'); setSidebarEditValue(selectedCustomerForSidebar.name || ''); }} />
                  </div>
                )}
              </h2>
              <X size={24} color="#888" style={{ cursor: 'pointer' }} onClick={() => setSelectedCustomerForSidebar(null)} />
            </div>
            
            <div style={{ padding: '24px', flex: 1, overflowY: 'auto' }}>
              <div style={{ marginBottom: '24px' }}>
                <div style={{ color: '#888', fontSize: '14px', marginBottom: '8px' }}>聯絡資訊</div>
                <div style={{ backgroundColor: '#222', borderRadius: '8px', padding: '16px', border: '1px solid #333' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                    <Phone size={16} color="#FFD700" style={{ flexShrink: 0 }} /> 
                    {editingSidebarField === 'phone' ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                        <input 
                          autoFocus
                          type="text" 
                          value={sidebarEditValue} 
                          onChange={(e) => setSidebarEditValue(e.target.value)}
                          style={{ flex: 1, padding: '4px 8px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '4px', outline: 'none', width: '100%' }}
                        />
                        <button onClick={() => handleSidebarSave('phone')} style={{ padding: '4px', background: '#FFD700', border: 'none', borderRadius: '4px', cursor: 'pointer', color: '#000', display: 'flex', alignItems: 'center' }}><Check size={16} /></button>
                        <button onClick={() => setEditingSidebarField(null)} style={{ padding: '4px', background: '#333', border: 'none', borderRadius: '4px', cursor: 'pointer', color: '#fff', display: 'flex', alignItems: 'center' }}><X size={16} /></button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                        <span>{selectedCustomerForSidebar.phone || '未設定'}</span>
                        <Edit2 size={14} color="#888" style={{ cursor: 'pointer' }} onClick={() => { setEditingSidebarField('phone'); setSidebarEditValue(selectedCustomerForSidebar.phone === '未設定' ? '' : (selectedCustomerForSidebar.phone || '')); }} />
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Mail size={16} color="#FFD700" style={{ flexShrink: 0 }} /> 
                    {editingSidebarField === 'email' ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                        <input 
                          autoFocus
                          type="email" 
                          value={sidebarEditValue} 
                          onChange={(e) => setSidebarEditValue(e.target.value)}
                          style={{ flex: 1, padding: '4px 8px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '4px', outline: 'none', width: '100%' }}
                        />
                        <button onClick={() => handleSidebarSave('email')} style={{ padding: '4px', background: '#FFD700', border: 'none', borderRadius: '4px', cursor: 'pointer', color: '#000', display: 'flex', alignItems: 'center' }}><Check size={16} /></button>
                        <button onClick={() => setEditingSidebarField(null)} style={{ padding: '4px', background: '#333', border: 'none', borderRadius: '4px', cursor: 'pointer', color: '#fff', display: 'flex', alignItems: 'center' }}><X size={16} /></button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selectedCustomerForSidebar.email || '未設定'}</span>
                        <Edit2 size={14} color="#888" style={{ cursor: 'pointer', flexShrink: 0 }} onClick={() => { setEditingSidebarField('email'); setSidebarEditValue(selectedCustomerForSidebar.email === '未設定' ? '' : (selectedCustomerForSidebar.email || '')); }} />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ marginBottom: '24px' }}>
                <div style={{ color: '#888', fontSize: '14px', marginBottom: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>標籤</span>
                </div>
                <div style={{ marginBottom: '12px' }}>
                  <TagInput
                    tags={sidebarTagInput}
                    onChange={setSidebarTagInput}
                    placeholder="輸入新標籤後按 Enter"
                  />
                  <div style={{ marginTop: '8px', textAlign: 'right' }}>
                    <button 
                      onClick={handleSidebarAddTag}
                      disabled={!sidebarTagInput || sidebarTagInput.length === 0}
                      style={{ padding: '6px 12px', backgroundColor: '#333', color: '#fff', border: '1px solid #444', borderRadius: '6px', cursor: (!sidebarTagInput || sidebarTagInput.length === 0) ? 'not-allowed' : 'pointer' }}
                    >確定新增</button>
                  </div>
                </div>
                <div style={{ backgroundColor: '#222', borderRadius: '8px', padding: '16px', border: '1px solid #333', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {(() => {
                    const displayTags = (Array.isArray(sidebarDetails.tags) && sidebarDetails.tags.length > 0)
                      ? sidebarDetails.tags
                      : (Array.isArray(selectedCustomerForSidebar.tag_objects) && selectedCustomerForSidebar.tag_objects.length > 0)
                        ? selectedCustomerForSidebar.tag_objects
                        : (Array.isArray(selectedCustomerForSidebar.tag) && selectedCustomerForSidebar.tag.length > 0)
                          ? selectedCustomerForSidebar.tag.map(t => (typeof t === 'object' ? t : { name: t, source_info: null }))
                          : [];
                    if (displayTags.length > 0) {
                      return displayTags.map((tagObj, i) => (
                        <span key={i} style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRadius: '16px', backgroundColor: '#333', fontSize: '13px', border: '1px solid #444', color: '#FFD700' }}>
                          <Tag size={12} style={{ marginRight: '6px' }} /> {tagObj.name}
                          <Tooltip title={renderSourceTooltip(tagObj.source_info)} arrow placement="top">
                            <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                              <Info size={13} style={{ marginLeft: '4px', cursor: 'pointer', color: '#FFD700' }} />
                            </span>
                          </Tooltip>
                          <X size={12} style={{ marginLeft: '6px', cursor: 'pointer', color: '#888' }} onClick={() => handleSidebarDeleteTag(tagObj.name)} />
                        </span>
                      ));
                    }
                    return <span style={{ color: '#666', fontSize: '14px' }}>無標籤</span>;
                  })()}
                </div>
              </div>

              <div style={{ marginBottom: '24px' }}>
                <div style={{ color: '#888', fontSize: '14px', marginBottom: '8px' }}>所屬客群</div>
                <div style={{ backgroundColor: '#222', borderRadius: '8px', padding: '16px', border: '1px solid #333', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {Array.isArray(selectedCustomerForSidebar.group_name) && selectedCustomerForSidebar.group_name.length > 0 ? (
                    selectedCustomerForSidebar.group_name.map((g, i) => (
                      <span key={i} style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRadius: '16px', backgroundColor: '#FFD700', fontSize: '13px', color: '#000', fontWeight: 'bold' }}>
                        <Users size={12} style={{ marginRight: '6px' }} /> {g}
                      </span>
                    ))
                  ) : (
                    <span style={{ color: '#666', fontSize: '14px' }}>未加入任何客群</span>
                  )}
                </div>
              </div>

              {/* 自動旅程 (Projects) */}
              <div style={{ marginBottom: '24px' }}>
                <div style={{ color: '#888', fontSize: '14px', marginBottom: '8px' }}>自動旅程</div>
                <div style={{ backgroundColor: '#222', borderRadius: '8px', padding: '16px', border: '1px solid #333', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {sidebarDetails.loading ? (
                    <span style={{ color: '#666', fontSize: '14px' }}>載入中...</span>
                  ) : (() => {
                    const displayProjects = (sidebarDetails.projects && sidebarDetails.projects.length > 0)
                      ? sidebarDetails.projects
                      : (selectedCustomerForSidebar.active_projects || selectedCustomerForSidebar.projects || []).map(p => ({
                          id: p.project_id || p.id,
                          name: p.project_name || p.name,
                          status: p.status || 'active',
                          source_info: p.source_info
                        }));
                    if (displayProjects.length > 0) {
                      return displayProjects.map((p, i) => (
                        <span key={i} style={{ 
                          display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRadius: '6px', fontSize: '13px', 
                          backgroundColor: p.status === 'active' ? 'rgba(0,200,0,0.1)' : p.status === 'completed' ? 'rgba(33,150,243,0.1)' : 'rgba(255,255,255,0.1)', 
                          border: `1px solid ${p.status === 'active' ? '#00c800' : p.status === 'completed' ? '#2196F3' : '#444'}`, 
                          color: p.status === 'active' ? '#00c800' : p.status === 'completed' ? '#2196F3' : '#ccc' 
                        }}>
                          {p.name} ({p.status === 'active' ? '進行中' : p.status === 'completed' ? '已完成' : p.status === 'paused' ? '已中斷' : p.status})
                          <Tooltip title={renderSourceTooltip(p.source_info)} arrow placement="top">
                            <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                              <Info size={13} style={{ marginLeft: '4px', cursor: 'pointer', color: p.status === 'active' ? '#00c800' : '#aaa' }} />
                            </span>
                          </Tooltip>
                          <X size={12} style={{ marginLeft: '6px', cursor: 'pointer', color: p.status === 'active' ? '#00c800' : p.status === 'completed' ? '#2196F3' : '#888' }} onClick={() => handleSidebarDeleteProject(p.id, p.name)} />
                        </span>
                      ));
                    }
                    return <span style={{ color: '#666', fontSize: '14px' }}>未加入任何旅程</span>;
                  })()}
                </div>
              </div>

              {/* 圖文選單 (Rich Menu) */}
              <div style={{ marginBottom: '24px' }}>
                <div style={{ color: '#888', fontSize: '14px', marginBottom: '8px' }}>圖文選單</div>
                <div style={{ backgroundColor: '#222', borderRadius: '8px', padding: '16px', border: '1px solid #333', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {sidebarDetails.loading ? (
                    <span style={{ color: '#666', fontSize: '14px' }}>載入中...</span>
                  ) : (sidebarDetails.rich_menu || selectedCustomerForSidebar.rich_menu) ? (() => {
                    const rm = sidebarDetails.rich_menu || selectedCustomerForSidebar.rich_menu;
                    return (
                      <span style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRadius: '6px', backgroundColor: 'rgba(255,215,0,0.1)', fontSize: '13px', border: '1px solid #FFD700', color: '#FFD700' }}>
                        {rm.name}
                        <Tooltip title={renderSourceTooltip(rm.source_info)} arrow placement="top">
                          <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                            <Info size={13} style={{ marginLeft: '4px', cursor: 'pointer', color: '#FFD700' }} />
                          </span>
                        </Tooltip>
                        <X size={12} style={{ marginLeft: '6px', cursor: 'pointer', color: '#FFD700' }} onClick={handleSidebarDeleteRichMenu} />
                      </span>
                    );
                  })() : (
                    <span style={{ color: '#aaa', fontSize: '14px' }}>預設圖文選單</span>
                  )}
                </div>
              </div>
            </div>

            <div style={{ padding: '24px', borderTop: '1px solid #333' }}>
              <button 
                onClick={() => navigate(`/oa/${oaId}/messages?userId=${selectedCustomerForSidebar.user_id}`)}
                style={{ width: '100%', padding: '12px', backgroundColor: '#FFD700', color: '#000', border: 'none', borderRadius: '8px', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
              >
                <MessageSquare size={18} /> 跳轉至訊息中心
              </button>
            </div>
          </>
        )}
      </div>

      {/* MVP v1.2 Batch Modals */}
      {activeBatchModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 1100, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ backgroundColor: '#222', color: '#fff', width: '520px', borderRadius: '12px', padding: '24px', boxShadow: '0 10px 30px rgba(0,0,0,0.8)', border: '1px solid #444', position: 'relative' }}>
            
            {/* 1. Processing Spinner Overlay */}
            {batchStatus === 'processing' && (
              <div style={{ textAlign: 'center', padding: '30px 10px' }}>
                <Loader2 size={48} color="#FFD700" style={{ animation: 'spin 1s linear infinite', marginBottom: '16px' }} />
                <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '20px', color: '#FFD700' }}>批量操作執行中...</h3>
                <p style={{ margin: 0, color: '#aaa', fontSize: '14px' }}>系統正在為 {selectedUserIds.length} 位客戶處理請求，請稍候。</p>
              </div>
            )}

            {/* 2. Completed Result Overlay */}
            {batchStatus === 'completed' && batchResultData && (
              <div>
                <div style={{ borderBottom: '1px solid #333', pb: '12px', marginBottom: '16px' }}>
                  <h3 style={{ margin: 0, fontSize: '20px', color: '#FFD700' }}>批量操作完成</h3>
                  <div style={{ color: '#aaa', fontSize: '13px', marginTop: '4px' }}>
                    選取對象：{batchResultData.selected_count} 位客戶
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '20px' }}>
                  <div style={{ backgroundColor: 'rgba(0,255,136,0.1)', border: '1px solid #00ff88', padding: '12px', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '22px', fontWeight: 'bold', color: '#00ff88' }}>{batchResultData.success_count}</div>
                    <div style={{ fontSize: '12px', color: '#ccc' }}>成功</div>
                  </div>
                  <div style={{ backgroundColor: 'rgba(255,215,0,0.1)', border: '1px solid #FFD700', padding: '12px', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '22px', fontWeight: 'bold', color: '#FFD700' }}>{batchResultData.skipped_count}</div>
                    <div style={{ fontSize: '12px', color: '#ccc' }}>略過</div>
                  </div>
                  <div style={{ backgroundColor: 'rgba(255,77,77,0.1)', border: '1px solid #ff4d4d', padding: '12px', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '22px', fontWeight: 'bold', color: '#ff4d4d' }}>{batchResultData.failed_count}</div>
                    <div style={{ fontSize: '12px', color: '#ccc' }}>失敗</div>
                  </div>
                </div>

                {(batchResultData.skipped_count > 0 || batchResultData.failed_count > 0) && (
                  <div style={{ marginBottom: '20px' }}>
                    <button onClick={() => setShowFailureDetails(!showFailureDetails)} style={{ background: 'transparent', border: '1px solid #555', color: '#ccc', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px' }}>
                      {showFailureDetails ? '隱藏略過/失敗原因' : '查看略過與失敗原因'}
                    </button>
                    {showFailureDetails && (
                      <div style={{ marginTop: '10px', maxHeight: '180px', overflowY: 'auto', backgroundColor: '#111', border: '1px solid #333', borderRadius: '6px', padding: '10px' }}>
                        {batchResultData.results.filter(r => r.status !== 'success').map((r, i) => (
                          <div key={i} style={{ fontSize: '12px', padding: '4px 0', borderBottom: '1px solid #222', display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ color: '#aaa', fontFamily: 'monospace' }}>{r.user_id}</span>
                            <span style={{ color: r.status === 'skipped' ? '#FFD700' : '#ff4d4d' }}>[{r.status === 'skipped' ? '略過' : '失敗'}] {r.reason || '無備註'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button onClick={handleFinishBatchModal} style={{ padding: '8px 20px', backgroundColor: '#FFD700', color: '#000', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '14px' }}>
                    完成
                  </button>
                </div>
              </div>
            )}

            {/* 3. Setup Modals (idle state) */}
            {batchStatus === 'idle' && (
              <>
                {/* 3.1 Remove Tags Modal */}
                {activeBatchModal === 'remove_tags' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                      <h3 style={{ margin: 0, fontSize: '18px', color: '#FFD700' }}>批量移除標籤</h3>
                      <X size={20} style={{ cursor: 'pointer' }} onClick={() => setActiveBatchModal(null)} />
                    </div>
                    <div style={{ color: '#ccc', fontSize: '14px', marginBottom: '16px' }}>
                      已選取客戶：<strong style={{ color: '#FFD700' }}>{selectedUserIds.length} 位</strong>
                    </div>

                    <div style={{ marginBottom: '16px' }}>
                      <label style={{ fontSize: '13px', color: '#aaa', display: 'block', marginBottom: '8px' }}>選擇要移除的標籤：</label>
                      <TagInput tags={batchTagsToRemove} onChange={setBatchTagsToRemove} placeholder="選擇或輸入標籤按 Enter..." />
                    </div>

                    <div style={{ backgroundColor: '#1a1a1a', border: '1px dashed #444', borderRadius: '8px', padding: '12px', fontSize: '12px', color: '#888', marginBottom: '20px', lineHeight: '1.6' }}>
                      說明：<br/>
                      ・沒有該標籤的客戶將記錄為略過<br/>
                      ・不追溯標籤原始來源<br/>
                      ・不回滾由標籤觸發的其他行為
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                      <button onClick={() => setActiveBatchModal(null)} style={{ padding: '8px 16px', backgroundColor: 'transparent', border: '1px solid #555', color: '#ccc', borderRadius: '6px', cursor: 'pointer' }}>取消</button>
                      <button 
                        onClick={() => handleExecuteBatchOperation('remove_tags', { tag_names: batchTagsToRemove })}
                        disabled={batchTagsToRemove.length === 0}
                        style={{ padding: '8px 16px', backgroundColor: batchTagsToRemove.length > 0 ? '#ff4d4d' : '#555', color: '#fff', border: 'none', borderRadius: '6px', cursor: batchTagsToRemove.length > 0 ? 'pointer' : 'not-allowed', fontWeight: 'bold' }}
                      >
                        確認移除
                      </button>
                    </div>
                  </div>
                )}

                {/* 3.2 Rich Menu Modal */}
                {activeBatchModal === 'richmenu' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                      <h3 style={{ margin: 0, fontSize: '18px', color: '#FFD700' }}>批量圖文選單操作</h3>
                      <X size={20} style={{ cursor: 'pointer' }} onClick={() => setActiveBatchModal(null)} />
                    </div>

                    <div style={{ marginBottom: '16px' }}>
                      <label style={{ fontSize: '13px', color: '#aaa', display: 'block', marginBottom: '8px' }}>操作類型：</label>
                      <div style={{ display: 'flex', gap: '20px' }}>
                        <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}>
                          <input type="radio" name="rmMode" checked={batchRichMenuMode === 'apply'} onChange={() => setBatchRichMenuMode('apply')} /> 套用圖文選單
                        </label>
                        <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}>
                          <input type="radio" name="rmMode" checked={batchRichMenuMode === 'unlink'} onChange={() => setBatchRichMenuMode('unlink')} /> 解除圖文選單連結
                        </label>
                      </div>
                    </div>

                    {batchRichMenuMode === 'apply' && (
                      <div style={{ marginBottom: '16px' }}>
                        <label style={{ fontSize: '13px', color: '#aaa', display: 'block', marginBottom: '8px' }}>選擇套用目標：</label>
                        <select 
                          value={selectedBatchRichMenuId} 
                          onChange={(e) => setSelectedBatchRichMenuId(e.target.value)}
                          style={{ width: '100%', padding: '10px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '6px', outline: 'none' }}
                        >
                          {availableRichMenus.map((rm) => (
                            <option key={rm.rich_menu_id || rm.id} value={rm.rich_menu_id || rm.id}>
                              {rm.name || rm.rich_menu_id}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div style={{ color: '#ccc', fontSize: '13px', marginBottom: '16px' }}>
                      已選取客戶：<strong style={{ color: '#FFD700' }}>{selectedUserIds.length} 位</strong>
                    </div>

                    <div style={{ backgroundColor: '#1a1a1a', border: '1px dashed #444', borderRadius: '8px', padding: '12px', fontSize: '12px', color: '#888', marginBottom: '20px', lineHeight: '1.6' }}>
                      解連說明：<br/>
                      ・有預設選單：改為顯示預設選單<br/>
                      ・無預設選單：不顯示圖文選單<br/>
                      ・目前已是相同選單者將記錄為略過
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                      <button onClick={() => setActiveBatchModal(null)} style={{ padding: '8px 16px', backgroundColor: 'transparent', border: '1px solid #555', color: '#ccc', borderRadius: '6px', cursor: 'pointer' }}>取消</button>
                      <button 
                        onClick={() => handleExecuteBatchOperation(batchRichMenuMode === 'apply' ? 'apply_richmenu' : 'unlink_richmenu', { rich_menu_id: selectedBatchRichMenuId })}
                        style={{ padding: '8px 16px', backgroundColor: '#FFD700', color: '#000', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
                      >
                        確認執行
                      </button>
                    </div>
                  </div>
                )}

                {/* 3.3 Automation Journey Modal */}
                {activeBatchModal === 'journey' && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                      <h3 style={{ margin: 0, fontSize: '18px', color: '#FFD700' }}>批量自動旅程操作</h3>
                      <X size={20} style={{ cursor: 'pointer' }} onClick={() => setActiveBatchModal(null)} />
                    </div>

                    <div style={{ marginBottom: '16px' }}>
                      <label style={{ fontSize: '13px', color: '#aaa', display: 'block', marginBottom: '8px' }}>操作類型：</label>
                      <div style={{ display: 'flex', gap: '20px' }}>
                        <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}>
                          <input type="radio" name="jMode" checked={batchJourneyMode === 'enroll'} onChange={() => setBatchJourneyMode('enroll')} /> 加入自動旅程
                        </label>
                        <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}>
                          <input type="radio" name="jMode" checked={batchJourneyMode === 'stop'} onChange={() => setBatchJourneyMode('stop')} /> 停止自動旅程
                        </label>
                      </div>
                    </div>

                    <div style={{ marginBottom: '16px' }}>
                      <label style={{ fontSize: '13px', color: '#aaa', display: 'block', marginBottom: '8px' }}>選擇旅程：</label>
                      <select 
                        value={selectedBatchProjectId} 
                        onChange={(e) => setSelectedBatchProjectId(e.target.value)}
                        style={{ width: '100%', padding: '10px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '6px', outline: 'none' }}
                      >
                        {availableProjects.map((p) => (
                          <option key={p.project_id || p.id} value={p.project_id || p.id}>
                            {p.project_name || p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {batchJourneyMode === 'stop' && (
                      <div style={{ marginBottom: '16px' }}>
                        <label style={{ fontSize: '13px', color: '#aaa', display: 'block', marginBottom: '6px' }}>停止原因（選填）：</label>
                        <input 
                          type="text"
                          value={batchStopReason}
                          onChange={(e) => setBatchStopReason(e.target.value)}
                          placeholder="例如：活動名單調整..."
                          style={{ width: '100%', padding: '8px 12px', backgroundColor: '#111', color: '#fff', border: '1px solid #444', borderRadius: '6px', outline: 'none', fontSize: '14px' }}
                        />
                      </div>
                    )}

                    <div style={{ color: '#ccc', fontSize: '13px', marginBottom: '16px' }}>
                      已選取客戶：<strong style={{ color: '#FFD700' }}>{selectedUserIds.length} 位</strong>
                    </div>

                    <div style={{ backgroundColor: '#1a1a1a', border: '1px dashed #444', borderRadius: '8px', padding: '12px', fontSize: '12px', color: '#888', marginBottom: '20px', lineHeight: '1.6' }}>
                      規則說明：<br/>
                      ・加入：已在旅程進行中的客戶將記錄為略過<br/>
                      ・停止：未加入、已完成或已停止者將記錄為略過
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                      <button onClick={() => setActiveBatchModal(null)} style={{ padding: '8px 16px', backgroundColor: 'transparent', border: '1px solid #555', color: '#ccc', borderRadius: '6px', cursor: 'pointer' }}>取消</button>
                      <button 
                        onClick={() => handleExecuteBatchOperation(batchJourneyMode === 'enroll' ? 'enroll_journey' : 'stop_journey', { project_id: selectedBatchProjectId, stop_reason: batchStopReason })}
                        style={{ padding: '8px 16px', backgroundColor: '#FFD700', color: '#000', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}
                      >
                        確認執行
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

          </div>
        </div>
      )}

    </div>
  );
};

export default CustomerCenter;
