import React, { useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import InsightsIcon from '@mui/icons-material/Insights';
import LaunchIcon from '@mui/icons-material/Launch';
import DownloadIcon from '@mui/icons-material/Download';
import api from '../api';
import TagInput from '../components/TagInput';
import { useAuth } from '../contexts/AuthContext';
import { useParams } from 'react-router-dom';
import { useToast } from '../contexts/ToastContext';

const fieldSx = {
  '& .MuiInputBase-input, & .MuiInputBase-inputMultiline': { color: 'white' },
  '& .MuiInputLabel-root': { color: '#B0B0B0' },
  '& .MuiFormHelperText-root': { color: '#888' },
  '& .MuiOutlinedInput-root': {
    '& fieldset': { borderColor: '#555' },
    '&:hover fieldset': { borderColor: '#888' },
    '&.Mui-focused fieldset': { borderColor: 'var(--primary-yellow)' },
  },
};

const selectSx = {
  color: 'white',
  '.MuiOutlinedInput-notchedOutline': { borderColor: '#555' },
  '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#888' },
  '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: 'var(--primary-yellow)' },
  '.MuiSvgIcon-root': { color: '#B0B0B0' },
};

const answerTypes = [
  { value: 'text', label: '文字' },
  { value: 'textarea', label: '多行文字' },
  { value: 'number', label: '數字' },
  { value: 'single_choice', label: '單選' },
  { value: 'multiple_choice', label: '多選' },
  { value: 'phone', label: '手機' },
  { value: 'email', label: 'Email' },
  { value: 'date', label: '日期' },
  { value: 'time', label: '時間' },
];

const emptyQuestion = () => ({
  content: '',
  answer_type: 'text',
  required: true,
  condition_type: '1',
  condition_detail: '',
  rangeEnabled: false,
  rangeMin: '',
  rangeMax: '',
  optionsText: '',
  tags: [],
});

const LIFF_ENTRY_URL = 'https://liff.line.me/2009851813-eNpc9OUb';

const roundTimeToNearest5Minutes = (timeStr) => {
  if (!timeStr || !/^\d{2}:\d{2}/.test(timeStr)) return '';
  const [hStr, mStr] = timeStr.slice(0, 5).split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m)) return '';
  let total = Math.round((h * 60 + m) / 5) * 5;
  if (total < 0) total = 0;
  if (total > 23 * 60 + 55) total = 23 * 60 + 55;
  const rh = String(Math.floor(total / 60)).padStart(2, '0');
  const rm = String(total % 60).padStart(2, '0');
  return `${rh}:${rm}`;
};

const parseRangeDetail = (answerType, conditionDetail) => {
  if ((answerType !== 'date' && answerType !== 'time') || !conditionDetail) {
    return { rangeEnabled: false, rangeMin: '', rangeMax: '' };
  }
  try {
    const parsed = typeof conditionDetail === 'string' ? JSON.parse(conditionDetail) : conditionDetail;
    if (parsed && typeof parsed === 'object' && parsed.enabled) {
      return {
        rangeEnabled: true,
        rangeMin: String(parsed.min || '').trim(),
        rangeMax: String(parsed.max || '').trim(),
      };
    }
  } catch (e) {
    // 舊問卷或非 JSON 字串視為未啟用
  }
  return { rangeEnabled: false, rangeMin: '', rangeMax: '' };
};

const buildRangeDetail = (q) => {
  if (q.answer_type !== 'date' && q.answer_type !== 'time') {
    return q.condition_detail || '';
  }
  if (!q.rangeEnabled) {
    return '';
  }
  const minVal = q.answer_type === 'time' ? roundTimeToNearest5Minutes(q.rangeMin) : (q.rangeMin || '').trim();
  const maxVal = q.answer_type === 'time' ? roundTimeToNearest5Minutes(q.rangeMax) : (q.rangeMax || '').trim();
  return JSON.stringify({ enabled: true, min: minVal, max: maxVal });
};

const roundToNearest5Minutes = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;

  const ms = 1000 * 60 * 5; // 5 分鐘
  const rounded = new Date(Math.round(d.getTime() / ms) * ms);

  const pad = (n) => String(n).padStart(2, '0');
  const year = rounded.getFullYear();
  const month = pad(rounded.getMonth() + 1);
  const day = pad(rounded.getDate());
  const hours = pad(rounded.getHours());
  const minutes = pad(rounded.getMinutes());

  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

export default function Questionnaire() {
  const { oaId } = useParams();
  const { myOAs } = useAuth();
  const { showToast } = useToast();
  const authHeaders = useMemo(() => ({ headers: { 'X-OA-ID': oaId } }), [oaId]);
  const botAppName = useMemo(() => {
    const currentOA = myOAs.find(oa => oa.id.toString() === oaId?.toString());
    return currentOA?.other_settings?.app_name || '';
  }, [myOAs, oaId]);

  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedSurvey, setSelectedSurvey] = useState(null);
  const [responses, setResponses] = useState([]);
  const [responsesOpen, setResponsesOpen] = useState(false);
  const [loadingResponses, setLoadingResponses] = useState(false);
  const [editingSurveyKey, setEditingSurveyKey] = useState(null);

  const [projectsList, setProjectsList] = useState([]);
  const [richMenusList, setRichMenusList] = useState([]);
  const [lineGroupsList, setLineGroupsList] = useState([]);

  const [form, setForm] = useState({
    title: '',
    description: '',
    status: 'published',
    startTime: '',
    endTime: '',
    finishMessage: '感謝你的填寫',
    themeColor: '#F8FAFC',
    bgImage: '',
    finishTags: [],
    finishJourney: '',
    finishMenu: '',
    questions: [emptyQuestion()],
  });

  const fetchSurveys = async () => {
    setLoading(true);
    try {
      const res = await api.get('/liff-questionnaires', authHeaders);
      setSurveys(res.data.surveys || []);
    } catch (e) {
      showToast(e.response?.data?.error || '讀取 LIFF 問卷失敗', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchProjectsAndMenus = async () => {
    try {
      const [projRes, rmRes, grpRes] = await Promise.all([
        api.get('/projects', authHeaders),
        api.get('/richmenu/metadata', authHeaders),
        api.get('/liff-questionnaires/line-groups', authHeaders).catch(() => ({ data: { groups: [] } })),
      ]);
      setProjectsList(Array.isArray(projRes.data) ? projRes.data : (projRes.data?.projects || []));
      setRichMenusList(Array.isArray(rmRes.data) ? rmRes.data : []);
      setLineGroupsList(Array.isArray(grpRes.data?.groups) ? grpRes.data.groups : []);
    } catch (e) {
      console.error('Failed to fetch projects or rich menus:', e);
    }
  };

  useEffect(() => {
    fetchSurveys();
    fetchProjectsAndMenus();
    setEditingSurveyKey(null);
    resetForm();
  }, [oaId]);

  const updateQuestion = (index, patch) => {
    setForm(prev => ({
      ...prev,
      questions: prev.questions.map((q, i) => (i === index ? { ...q, ...patch } : q)),
    }));
  };

  const makeLiffUrl = (survey, includeDynamicGroup = true) => {
    const url = new URL(LIFF_ENTRY_URL);
    url.searchParams.set('oaId', oaId);
    url.searchParams.set('surveyId', survey.survey_key);
    const appName = survey.bot_app_name || botAppName;
    if (appName) url.searchParams.set('botAppName', appName);

    // 自動獲取後端 API Origin 並帶入 query string
    let backendUrl = '';
    const baseURL = api.defaults.baseURL || '';
    if (baseURL.startsWith('http')) {
      backendUrl = baseURL.replace(/\/api$/, '');
    } else {
      const { protocol, hostname, port } = window.location;
      if (port === '5016') {
        backendUrl = `${protocol}//${hostname}:5017`;
      } else if (port === '9016') {
        backendUrl = `${protocol}//${hostname}:9017`;
      } else {
        backendUrl = `${protocol}//${hostname}${port ? ':' + port : ''}`;
      }
    }
    if (backendUrl) {
      url.searchParams.set('backend', backendUrl);
    }

    return includeDynamicGroup ? `${url.toString()}&groupId=<%m.groupid%>` : url.toString();
  };

  const copyText = async (text, message = '已複製') => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(message, 'success');
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.top = "0";
        textArea.style.left = "0";
        textArea.style.position = "fixed";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
          const successful = document.execCommand('copy');
          if (successful) {
            showToast(message, 'success');
          } else {
            showToast('複製連結失敗，請手動複製', 'warning');
          }
        } catch (err) {
          showToast('複製連結失敗，請手動複製', 'warning');
        }
        document.body.removeChild(textArea);
      }
    } catch (err) {
      console.error('Failed to copy text: ', err);
      showToast('複製連結失敗，請手動複製', 'warning');
    }
  };

  const handleStartEdit = async (survey) => {
    setSaving(true);
    try {
      showToast('正在讀取問卷詳情...', 'info');
      const res = await api.get(`/liff-questionnaires/${survey.survey_key}`, authHeaders);
      const detail = res.data.survey;
      setEditingSurveyKey(detail.survey_key);
      setForm({
        title: detail.title || '',
        description: detail.description || '',
        status: detail.status || 'published',
        startTime: detail.start_time ? roundToNearest5Minutes(detail.start_time.replace(' ', 'T')) : '',
        endTime: detail.end_time ? roundToNearest5Minutes(detail.end_time.replace(' ', 'T')) : '',
        finishMessage: detail.finish_message || '感謝你的填寫',
        themeColor: detail.theme_color || '#F8FAFC',
        bgImage: detail.bg_image || '',
        finishTags: detail.finish_tags || detail.default_tags || [],
        finishJourney: detail.finish_journey ? String(detail.finish_journey) : '',
        finishMenu: detail.finish_menu ? String(detail.finish_menu) : '',
        questions: detail.questions.map(q => {
          const rangeCfg = parseRangeDetail(q.answer_type, q.condition_detail);
          return {
            id: q.id,
            content: q.content || '',
            answer_type: q.answer_type || 'text',
            required: q.required !== undefined ? q.required : true,
            condition_type: q.condition_type || '1',
            condition_detail: q.condition_detail || '',
            rangeEnabled: rangeCfg.rangeEnabled,
            rangeMin: rangeCfg.rangeMin,
            rangeMax: rangeCfg.rangeMax,
            optionsText: Array.isArray(q.options) ? q.options.join(',') : (q.options || ''),
            tags: q.tags || [],
          };
        }),
      });
      showToast(`已載入問卷「${detail.title}」`, 'info');
    } catch (e) {
      showToast(e.response?.data?.error || '讀取問卷詳情失敗', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setEditingSurveyKey(null);
    resetForm();
  };

  const resetForm = () => {
    setForm({
      title: '',
      description: '',
      status: 'published',
      startTime: '',
      endTime: '',
      finishMessage: '感謝你的填寫',
      themeColor: '#F8FAFC',
      bgImage: '',
      finishTags: [],
      finishJourney: '',
      finishMenu: '',
      questions: [emptyQuestion()],
    });
  };

  const handleSubmit = async () => {
    if (!form.title.trim()) {
      showToast('請輸入問卷名稱', 'error');
      return;
    }
    if (form.questions.some(q => !q.content.trim())) {
      showToast('每一題都需要題目內容', 'error');
      return;
    }

    // 驗證日期 / 時間題型的區間限制（啟用時起迄皆必填，且不支援跨日）
    for (let i = 0; i < form.questions.length; i += 1) {
      const q = form.questions[i];
      if ((q.answer_type === 'date' || q.answer_type === 'time') && q.rangeEnabled) {
        const label = q.answer_type === 'date' ? '日期' : '時間';
        const minVal = q.answer_type === 'time' ? roundTimeToNearest5Minutes(q.rangeMin) : (q.rangeMin || '').trim();
        const maxVal = q.answer_type === 'time' ? roundTimeToNearest5Minutes(q.rangeMax) : (q.rangeMax || '').trim();
        if (!minVal || !maxVal) {
          showToast(`第 ${i + 1} 題：已啟用${label}區間限制，開始與結束${label}皆為必填`, 'error');
          return;
        }
        if (maxVal < minVal) {
          showToast(
            q.answer_type === 'time'
              ? `第 ${i + 1} 題：結束時間不可早於開始時間（不支援跨日）`
              : `第 ${i + 1} 題：結束日期不可早於開始日期`,
            'error'
          );
          return;
        }
      }
    }

    const normalizedStartTime = roundToNearest5Minutes(form.startTime);
    const normalizedEndTime = roundToNearest5Minutes(form.endTime);
    if (normalizedStartTime && normalizedEndTime && new Date(normalizedEndTime) <= new Date(normalizedStartTime)) {
      showToast('結束時間必須晚於開始時間', 'error');
      return;
    }

    setSaving(true);
    try {
      showToast(editingSurveyKey ? '正在儲存修改...' : '正在建立問卷...', 'info');
      const payload = {
        title: form.title,
        description: form.description,
        status: form.status,
        bot_app_name: botAppName,
        start_time: normalizedStartTime,
        end_time: normalizedEndTime,
        finish_message: form.finishMessage,
        theme_color: form.themeColor,
        bg_image: form.bgImage,
        finish_tags: form.finishTags,
        finish_journey: form.finishJourney,
        finish_menu: form.finishMenu,
        default_tags: form.finishTags,
        questions: form.questions.map((q, index) => ({
          id: q.id,
          content: q.content,
          answer_type: q.answer_type,
          required: q.required,
          condition_type: q.answer_type === 'number' ? '2' : q.answer_type === 'phone' ? '5' : q.answer_type === 'email' ? '6' : q.answer_type === 'date' ? '7' : q.answer_type === 'time' ? '8' : q.answer_type.includes('choice') ? '3' : (q.condition_type === '4' ? '4' : '1'),
          condition_detail: buildRangeDetail(q),
          options: q.optionsText,
          tags: q.tags,
          question_no: index + 1,
        })),
      };
      
      let res;
      if (editingSurveyKey) {
        res = await api.put(`/liff-questionnaires/${editingSurveyKey}`, payload, authHeaders);
        showToast('LIFF 問卷已更新', 'success');
      } else {
        res = await api.post('/liff-questionnaires', payload, authHeaders);
        showToast('LIFF 問卷已建立', 'success');
      }
      
      const survey = res.data.survey;
      await fetchSurveys();
      resetForm();
      setEditingSurveyKey(null);
      
      if (!editingSurveyKey) {
        setSelectedSurvey(survey);
        await copyText(makeLiffUrl(survey), '問卷已建立，LIFF 連結也已複製');
      }
    } catch (e) {
      showToast(e.response?.data?.error || (editingSurveyKey ? '更新問卷失敗' : '建立問卷失敗'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('錯誤：必須為圖片檔 (JPEG/PNG)', 'error');
      return;
    }
    if (file.size > 1024 * 1024) {
      showToast('圖片大小不可超過 1 MB', 'error');
      return;
    }
    setSaving(true);
    showToast('圖片上傳中...', 'info');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/upload/github', formData, {
        headers: { 'Content-Type': 'multipart/form-data', 'X-OA-ID': oaId }
      });
      if (res.data && res.data.url) {
        setForm(prev => ({ ...prev, bgImage: res.data.url }));
        showToast('圖片上傳成功', 'success');
      }
    } catch (err) {
      showToast(err.response?.data?.message || '圖片上傳失敗', 'error');
    } finally {
      setSaving(false);
      e.target.value = ''; // Reset input
    }
  };

  const handleDelete = async (survey) => {
    const confirmResult = await Swal.fire({
      title: '確定刪除',
      text: `確定刪除「${survey.title}」？作答資料也會一起刪除。`,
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
      await api.delete(`/liff-questionnaires/${survey.survey_key}`, authHeaders);
      showToast('問卷已刪除', 'success');
      fetchSurveys();
    } catch (e) {
      showToast(e.response?.data?.error || '刪除失敗', 'error');
    }
  };

  const openResponses = async (survey) => {
    setSelectedSurvey(survey);
    setResponsesOpen(true);
    setLoadingResponses(true);
    try {
      const res = await api.get(`/liff-questionnaires/${survey.survey_key}/responses`, authHeaders);
      setResponses(res.data.responses || []);
    } catch (e) {
      showToast(e.response?.data?.error || '讀取作答失敗', 'error');
    } finally {
      setLoadingResponses(false);
    }
  };

  const handleDownload = async (survey) => {
    showToast('準備下載中...', 'info');
    try {
      const res = await api.get(`/liff-questionnaires/${survey.survey_key}/download`, {
        ...authHeaders,
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${survey.title}_問卷結果.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      showToast('下載失敗', 'error');
    }
  };

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '420px minmax(0, 1fr)', gap: 3 }}>
      <Box>
        <Typography variant="h5" sx={{ color: 'var(--primary-yellow)', fontWeight: 'bold', mb: 2 }}>
          LIFF 問卷管理
        </Typography>

        <Paper sx={{ p: 2, background: '#222', border: '1px solid #444' }}>
          <Typography sx={{ color: '#fff', fontWeight: 'bold', mb: 2 }}>
            {editingSurveyKey ? '編輯問卷' : '建立問卷'}
          </Typography>
          <TextField fullWidth size="small" label="問卷名稱" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} sx={{ ...fieldSx, mb: 2 }} />
          <TextField fullWidth multiline minRows={2} size="small" label="問卷說明" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} sx={{ ...fieldSx, mb: 2 }} />


          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, mb: 2 }}>
            <TextField
              size="small"
              type="datetime-local"
              label="開始時間"
              InputLabelProps={{ shrink: true }}
              inputProps={{ step: 300 }}
              value={form.startTime}
              onChange={e => setForm({ ...form, startTime: e.target.value })}
              onBlur={() => setForm(prev => ({ ...prev, startTime: roundToNearest5Minutes(prev.startTime) }))}
              sx={fieldSx}
            />
            <TextField
              size="small"
              type="datetime-local"
              label="結束時間"
              InputLabelProps={{ shrink: true }}
              inputProps={{ step: 300 }}
              value={form.endTime}
              onChange={e => setForm({ ...form, endTime: e.target.value })}
              onBlur={() => setForm(prev => ({ ...prev, endTime: roundToNearest5Minutes(prev.endTime) }))}
              sx={fieldSx}
            />
          </Box>

          <TextField fullWidth size="small" label="完成訊息" value={form.finishMessage} onChange={e => setForm({ ...form, finishMessage: e.target.value })} sx={{ ...fieldSx, mb: 2 }} />

          <Box sx={{ display: 'flex', gap: 2, mb: 2, alignItems: 'center' }}>
            <TextField 
              size="small" 
              label="問卷主題顏色 (色碼)" 
              value={form.themeColor} 
              onChange={e => setForm({ ...form, themeColor: e.target.value })} 
              sx={{ ...fieldSx, flex: 1 }} 
              placeholder="#F8FAFC"
            />
            <input 
              type="color" 
              value={/^#[0-9A-Fa-f]{6}$/.test(form.themeColor) ? form.themeColor : '#F8FAFC'} 
              onChange={e => setForm({ ...form, themeColor: e.target.value.toUpperCase() })} 
              style={{ width: '40px', height: '40px', padding: 0, border: 'none', cursor: 'pointer', backgroundColor: 'transparent' }} 
              title="選擇顏色"
            />
          </Box>

          <Box sx={{ display: 'flex', gap: 2, mb: 2, alignItems: 'center', background: '#2a2a2a', p: 1.5, borderRadius: 1, border: '1px solid #444' }}>
            <Button variant="outlined" component="label" sx={{ color: 'white', borderColor: '#555', minWidth: '120px' }} disabled={saving}>
              {saving ? '上傳中...' : '上傳背景底圖'}
              <input type="file" hidden accept="image/*" onChange={handleImageUpload} />
            </Button>
            {form.bgImage && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1, overflow: 'hidden' }}>
                <img src={form.bgImage} alt="bg" style={{ height: '40px', borderRadius: '4px', objectFit: 'cover' }} />
                <Typography sx={{ color: '#aaa', fontSize: '12px', wordBreak: 'break-all', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{form.bgImage}</Typography>
                <IconButton size="small" onClick={() => setForm({...form, bgImage: ''})} sx={{ color: '#e57373', ml: 'auto' }}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            )}
            {!form.bgImage && (
              <Typography sx={{ color: '#888', fontSize: '12px' }}>可上傳 JPG/PNG (小於 1MB)，若未上傳將使用主題色背景</Typography>
            )}
          </Box>

          {/* 問卷完成後動作 */}
          <Box sx={{ p: 2, mb: 2, border: '1px solid #444', borderRadius: '8px', background: '#2a2a2a' }}>
            <Typography sx={{ color: 'var(--primary-yellow)', fontWeight: 'bold', mb: 1.5, fontSize: '0.95rem' }}>
              問卷完成後動作
            </Typography>
            <Box sx={{ mb: 2 }}>
              <Typography sx={{ color: '#B0B0B0', fontSize: '0.85rem', mb: 0.5 }}>完成後標籤</Typography>
              <TagInput
                tags={form.finishTags || []}
                onChange={finishTags => setForm({ ...form, finishTags })}
                placeholder="輸入完成後標籤並按 Enter"
              />
              <Typography sx={{ color: '#888', fontSize: '0.75rem', mt: 0.5 }}>無論回答哪些題目，送出問卷時皆會標註此標籤</Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
              <FormControl fullWidth size="small" sx={{ ...fieldSx, flex: 1 }}>
                <InputLabel sx={{ color: '#B0B0B0' }}>加入自動旅程</InputLabel>
                <Select
                  value={form.finishJourney || ''}
                  label="加入自動旅程"
                  onChange={e => setForm({ ...form, finishJourney: e.target.value })}
                  sx={selectSx}
                  MenuProps={{ PaperProps: { sx: { bgcolor: '#222', color: 'white' } } }}
                >
                  <MenuItem value="">-- 不加入旅程 --</MenuItem>
                  {projectsList.map(p => (
                    <MenuItem key={p.project_id || p.id} value={String(p.project_id || p.id)}>
                      {p.project_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl fullWidth size="small" sx={{ ...fieldSx, flex: 1 }}>
                <InputLabel sx={{ color: '#B0B0B0' }}>切換圖文選單</InputLabel>
                <Select
                  value={form.finishMenu || ''}
                  label="切換圖文選單"
                  onChange={e => setForm({ ...form, finishMenu: e.target.value })}
                  sx={selectSx}
                  MenuProps={{ PaperProps: { sx: { bgcolor: '#222', color: 'white' } } }}
                >
                  <MenuItem value="">-- 不切換選單 --</MenuItem>
                  {richMenusList.map(m => {
                    const menuVal = m.ui_uuid || m.richMenuId || m.rich_menu_id || m.id;
                    return (
                      <MenuItem key={menuVal} value={String(menuVal)}>
                        {m.name || m.richMenuId || m.rich_menu_id}
                      </MenuItem>
                    );
                  })}
                </Select>
              </FormControl>
            </Box>
          </Box>

          <Divider sx={{ borderColor: '#444', my: 2 }} />
          {form.questions.map((q, index) => (
            <Paper key={index} sx={{ p: 1.5, mb: 1.5, background: '#2a2a2a', border: '1px solid #444' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, gap: 1 }}>
                <Typography sx={{ color: 'var(--primary-yellow)', fontWeight: 'bold', flex: 1 }}>第 {index + 1} 題</Typography>
                <Tooltip title="刪除題目">
                  <span>
                    <IconButton size="small" disabled={form.questions.length === 1} onClick={() => setForm(prev => ({ ...prev, questions: prev.questions.filter((_, i) => i !== index) }))} sx={{ color: '#e57373' }}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
              <TextField fullWidth size="small" label="題目內容" value={q.content} onChange={e => updateQuestion(index, { content: e.target.value })} sx={{ ...fieldSx, mb: 1.5 }} />
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 1, mb: 1.5 }}>
                <FormControl size="small">
                  <InputLabel sx={{ color: '#B0B0B0' }}>答案類型</InputLabel>
                  <Select
                    value={q.answer_type}
                    label="答案類型"
                    onChange={e => updateQuestion(index, {
                      answer_type: e.target.value,
                      rangeEnabled: false,
                      rangeMin: '',
                      rangeMax: '',
                      condition_detail: '',
                    })}
                    sx={selectSx}
                  >
                    {answerTypes.map(type => <MenuItem key={type.value} value={type.value}>{type.label}</MenuItem>)}
                  </Select>
                </FormControl>
                <FormControlLabel
                  control={<Switch checked={q.required} onChange={e => updateQuestion(index, { required: e.target.checked })} />}
                  label={<Typography sx={{ color: '#ddd' }}>必填</Typography>}
                />
              </Box>
              {(q.answer_type === 'single_choice' || q.answer_type === 'multiple_choice') && (
                <TextField fullWidth size="small" label="選項" helperText="用逗號分隔" value={q.optionsText} onChange={e => updateQuestion(index, { optionsText: e.target.value })} sx={{ ...fieldSx, mb: 1.5 }} />
              )}
              {q.answer_type === 'date' && (
                <Box sx={{ p: 1.5, mb: 1.5, border: '1px solid #444', borderRadius: 1, background: '#222' }}>
                  <FormControlLabel
                    control={
                      <Switch
                        size="small"
                        checked={!!q.rangeEnabled}
                        onChange={e => updateQuestion(index, { rangeEnabled: e.target.checked })}
                      />
                    }
                    label={<Typography sx={{ color: '#ddd', fontSize: '0.85rem' }}>啟用日期區間限制</Typography>}
                  />
                  {q.rangeEnabled && (
                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, mt: 1 }}>
                      <TextField
                        size="small"
                        type="date"
                        label="開始日期"
                        InputLabelProps={{ shrink: true }}
                        value={q.rangeMin || ''}
                        onChange={e => updateQuestion(index, { rangeMin: e.target.value })}
                        sx={fieldSx}
                      />
                      <TextField
                        size="small"
                        type="date"
                        label="結束日期"
                        InputLabelProps={{ shrink: true }}
                        value={q.rangeMax || ''}
                        onChange={e => updateQuestion(index, { rangeMax: e.target.value })}
                        sx={fieldSx}
                      />
                    </Box>
                  )}
                </Box>
              )}
              {q.answer_type === 'time' && (
                <Box sx={{ p: 1.5, mb: 1.5, border: '1px solid #444', borderRadius: 1, background: '#222' }}>
                  <FormControlLabel
                    control={
                      <Switch
                        size="small"
                        checked={!!q.rangeEnabled}
                        onChange={e => updateQuestion(index, { rangeEnabled: e.target.checked })}
                      />
                    }
                    label={<Typography sx={{ color: '#ddd', fontSize: '0.85rem' }}>啟用時間區間限制</Typography>}
                  />
                  {q.rangeEnabled && (
                    <>
                      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, mt: 1 }}>
                        <TextField
                          size="small"
                          type="time"
                          label="開始時間"
                          InputLabelProps={{ shrink: true }}
                          inputProps={{ step: 300 }}
                          value={q.rangeMin || ''}
                          onChange={e => updateQuestion(index, { rangeMin: e.target.value })}
                          onBlur={() => updateQuestion(index, { rangeMin: roundTimeToNearest5Minutes(q.rangeMin) })}
                          sx={fieldSx}
                        />
                        <TextField
                          size="small"
                          type="time"
                          label="結束時間"
                          InputLabelProps={{ shrink: true }}
                          inputProps={{ step: 300 }}
                          value={q.rangeMax || ''}
                          onChange={e => updateQuestion(index, { rangeMax: e.target.value })}
                          onBlur={() => updateQuestion(index, { rangeMax: roundTimeToNearest5Minutes(q.rangeMax) })}
                          sx={fieldSx}
                        />
                      </Box>
                      <Typography sx={{ color: '#888', fontSize: '0.75rem', mt: 0.75 }}>
                        時間以 5 分鐘為刻度，且不支援跨日（結束時間須晚於或等於開始時間）
                      </Typography>
                    </>
                  )}
                </Box>
              )}
              <Box sx={{ mt: 1.5 }}>
                <Typography sx={{ color: '#B0B0B0', fontSize: '0.85rem', mb: 0.5 }}>答此題後加入標籤</Typography>
                <TagInput
                  tags={q.tags || []}
                  onChange={tags => updateQuestion(index, { tags })}
                  placeholder="選擇或輸入標籤..."
                />
                <Typography sx={{ color: '#888', fontSize: '0.75rem', mt: 0.5 }}>使用者有填寫此題時會加入標籤</Typography>
              </Box>
            </Paper>
          ))}

          <Button startIcon={<AddIcon />} onClick={() => setForm(prev => ({ ...prev, questions: [...prev.questions, emptyQuestion()] }))} sx={{ color: 'var(--primary-yellow)', mb: 2 }}>
            新增題目
          </Button>

          <Button fullWidth variant="contained" disabled={saving} onClick={handleSubmit} sx={{ background: 'var(--primary-yellow)', color: '#111', fontWeight: 'bold', mb: editingSurveyKey ? 1 : 0 }}>
            {saving ? (editingSurveyKey ? '儲存中...' : '建立中...') : (editingSurveyKey ? '儲存修改' : '建立 LIFF 問卷並複製連結')}
          </Button>
          {editingSurveyKey && (
            <Button fullWidth variant="outlined" disabled={saving} onClick={handleCancelEdit} sx={{ mt: 1, color: '#aaa', borderColor: '#555', '&:hover': { borderColor: '#888' }, fontWeight: 'bold' }}>
              取消編輯
            </Button>
          )}
        </Paper>
      </Box>

      <Box>
        {loading ? (
          <CircularProgress sx={{ color: 'var(--primary-yellow)' }} />
        ) : surveys.length === 0 ? (
          <Typography sx={{ color: '#888' }}>還沒有 LIFF 問卷。</Typography>
        ) : (
          surveys.map(survey => {
            let statusLabel = '草稿';
            let statusColor = '#555';
            
            if (survey.status === 'published') {
              const now = new Date();
              const start = survey.start_time ? new Date(survey.start_time) : null;
              const end = survey.end_time ? new Date(survey.end_time) : null;
              
              if (start && start > now) {
                statusLabel = '尚未開始';
                statusColor = '#ed6c02';
              } else if (end && end < now) {
                statusLabel = '已結束';
                statusColor = '#d32f2f';
              } else {
                statusLabel = '開放中';
                statusColor = '#2e7d32';
              }
            }
            
            const finishJourneyObj = projectsList.find(p => String(p.project_id || p.id) === String(survey.finish_journey));
            const finishMenuObj = richMenusList.find(m => String(m.ui_uuid || m.richMenuId || m.rich_menu_id || m.id) === String(survey.finish_menu));
            const finishTagsList = survey.finish_tags || survey.default_tags || [];

            return (
            <Paper key={survey.survey_key} sx={{ p: 2, mb: 2, background: '#222', border: '1px solid #444' }}>
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
                <Box sx={{ flex: 1 }}>
                  <Typography sx={{ color: '#fff', fontWeight: 'bold', fontSize: '1.1rem' }}>{survey.title}</Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
                    <Chip size="small" label={`${survey.question_count} 題`} sx={{ background: '#333', color: '#ddd' }} />
                    <Chip size="small" label={`${survey.response_count} 份作答`} sx={{ background: '#333', color: '#ddd' }} />
                    <Chip size="small" label={statusLabel} sx={{ background: statusColor, color: '#fff' }} />
                    {finishTagsList.map(tag => <Chip key={tag} size="small" label={`完成標籤: ${tag}`} sx={{ background: '#2e4c38', color: '#a5d6a7' }} />)}
                    {finishJourneyObj && <Chip size="small" label={`旅程: ${finishJourneyObj.project_name}`} sx={{ background: '#303f9f', color: '#c5cae9' }} />}
                    {finishMenuObj && <Chip size="small" label={`選單: ${finishMenuObj.name || finishMenuObj.richMenuId || finishMenuObj.rich_menu_id}`} sx={{ background: '#512da8', color: '#d1c4e9' }} />}
                    {(survey.question_tags || []).map(tag => <Chip key={tag} size="small" label={`題目標籤: ${tag}`} sx={{ background: '#4b3f12', color: '#ffe082' }} />)}
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center' }}>
                  <Tooltip title="編輯問卷">
                    <IconButton onClick={() => handleStartEdit(survey)} sx={{ color: '#4fc3f7' }}><EditIcon /></IconButton>
                  </Tooltip>
                  <Tooltip title="查看作答">
                    <IconButton onClick={() => openResponses(survey)} sx={{ color: '#ffb300' }}><InsightsIcon /></IconButton>
                  </Tooltip>
                  <Tooltip title="下載作答結果 (CSV)">
                    <IconButton onClick={() => handleDownload(survey)} sx={{ color: '#ba68c8' }}><DownloadIcon /></IconButton>
                  </Tooltip>
                  <Tooltip title="複製 LIFF 連結">
                    <IconButton onClick={() => copyText(makeLiffUrl(survey, true), 'LIFF 連結已複製')} sx={{ color: '#81c784' }}><ContentCopyIcon /></IconButton>
                  </Tooltip>
                  <Tooltip title="開啟 LIFF 連結">
                    <IconButton component="a" href={makeLiffUrl(survey, false)} target="_blank" rel="noreferrer" sx={{ color: '#4fc3f7' }}><LaunchIcon /></IconButton>
                  </Tooltip>
                  <Tooltip title="刪除">
                    <IconButton onClick={() => handleDelete(survey)} sx={{ color: '#e57373' }}><DeleteIcon /></IconButton>
                  </Tooltip>
                </Box>
              </Box>
            </Paper>
            );
          })
        )}
      </Box>

      <Dialog open={responsesOpen} onClose={() => setResponsesOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>{selectedSurvey?.title} 作答情況</DialogTitle>
        <DialogContent dividers sx={{ background: '#1f1f1f' }}>
          {loadingResponses ? (
            <CircularProgress sx={{ color: 'var(--primary-yellow)' }} />
          ) : responses.length === 0 ? (
            <Typography sx={{ color: '#888' }}>目前沒有作答。</Typography>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ color: '#ddd' }}>使用者</TableCell>
                  <TableCell sx={{ color: '#ddd' }}>時間</TableCell>
                  <TableCell sx={{ color: '#ddd' }}>標籤/來源</TableCell>
                  <TableCell sx={{ color: '#ddd' }}>答案</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {responses.map(row => (
                  <TableRow key={row.response_id}>
                    <TableCell sx={{ color: '#fff', verticalAlign: 'top' }}>
                      <div>{row.display_name}</div>
                      <Typography sx={{ color: '#888', fontSize: '0.75rem' }}>{row.line_user_id}</Typography>
                    </TableCell>
                    <TableCell sx={{ color: '#ccc', verticalAlign: 'top' }}>{row.submitted_at}</TableCell>
                    <TableCell sx={{ color: '#ccc', verticalAlign: 'top' }}>
                      {(row.source_meta?.default_tags || []).map(tag => <Chip key={tag} size="small" label={tag} sx={{ mr: 0.5, mb: 0.5, background: '#4b3f12', color: '#ffe082' }} />)}
                      {row.source_meta?.bot_app_name && <Typography sx={{ color: '#888', fontSize: '0.75rem' }}>bot: {row.source_meta.bot_app_name}</Typography>}
                      {row.source_meta?.group_id && (
                        <Typography sx={{ color: '#80cbc4', fontSize: '0.75rem' }}>
                          群組: {(lineGroupsList.find(g => g.group_id === row.source_meta.group_id)?.group_name) || row.source_meta.group_id}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ color: '#ddd' }}>
                      {row.answers.map(answer => (
                        <Box key={answer.question_id} sx={{ mb: 1 }}>
                          <Typography sx={{ color: '#aaa', fontSize: '0.78rem' }}>Q{answer.question_no}. {answer.question}</Typography>
                          <Typography sx={{ color: '#fff', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{answer.answer || '-'}</Typography>
                        </Box>
                      ))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
