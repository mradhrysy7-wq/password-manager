import React, { useCallback, useEffect, useState } from 'react';
import { ContactMessage, User, ViewState } from '../types';
import { api } from '../utils/api';

interface AdminViewProps {
  currentUser: User | null;
  onNavigate: (view: ViewState) => void;
  showFlash: (text: string, type: 'success' | 'error' | 'info') => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  currentUser,
  onNavigate,
  showFlash,
}) => {
  const [activeTab, setActiveTab] = useState<'users' | 'messages'>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [totalAccounts, setTotalAccounts] = useState(0);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<User | null>(null);
  const [confirmDeleteMessageId, setConfirmDeleteMessageId] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'admin';

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    const [usersRes, msgsRes] = await Promise.all([
      api.adminListUsers(),
      api.adminListMessages(),
    ]);

    if (!usersRes.ok) {
      setErrorMsg(usersRes.error || 'غير مصرح لك بالوصول إلى لوحة المشرف.');
      setUsers([]);
      setTotalAccounts(0);
    } else if (usersRes.data) {
      setUsers(usersRes.data.users || []);
      setTotalAccounts(usersRes.data.totalAccounts || 0);
    }

    if (msgsRes.ok && msgsRes.data) {
      setMessages(msgsRes.data.messages || []);
    } else if (!usersRes.ok) {
      setMessages([]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    if (isAdmin) {
      loadData();
    } else {
      setLoading(false);
    }
  }, [isAdmin, loadData]);

  if (!isAdmin) {
    return (
      <main className="wrap">
        <div className="card">
          <p style={{ color: 'var(--danger)', fontWeight: 700 }}>
            ⛔ غير مسموح. هذه الصفحة مخصصة للمشرفين فقط ويتم التحقق من الصلاحية على الخادم.
          </p>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ marginTop: '12px' }}
            onClick={() => onNavigate({ view: 'home' })}
          >
            العودة للرئيسية
          </button>
        </div>
      </main>
    );
  }

  const handleDeleteUser = async (user: User) => {
    setConfirmDeleteUser(null);
    const res = await api.adminDeleteUser(user.id);
    if (!res.ok) {
      showFlash(res.error, 'error');
      return;
    }
    showFlash(`تم حذف المستخدم "${user.username}" بنجاح.`, 'success');
    await loadData();
  };

  const handleMarkRead = async (id: string) => {
    const res = await api.adminMarkMessageRead(id);
    if (!res.ok) {
      showFlash(res.error, 'error');
      return;
    }
    setMessages(prev => prev.map(m => (m.id === id ? { ...m, read: true } : m)));
  };

  const handleDeleteMessage = async (id: string) => {
    setConfirmDeleteMessageId(null);
    const res = await api.adminDeleteMessage(id);
    if (!res.ok) {
      showFlash(res.error, 'error');
      return;
    }
    setMessages(prev => prev.filter(m => m.id !== id));
    showFlash('تم حذف الرسالة بنجاح.', 'success');
  };

  const unreadCount = messages.filter(m => !m.read).length;

  return (
    <main className="wrap">
      <nav className="breadcrumb">
        <button type="button" onClick={() => onNavigate({ view: 'home' })}>
          الرئيسية
        </button>{' '}
        › <span>لوحة المشرف</span>
      </nav>

      <div
        className="card"
        style={{
          marginBottom: '16px',
          borderRight: '4px solid #38bdf8',
          padding: '14px 18px',
        }}
      >
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--text)' }}>
          🛡️ خصوصية المستخدمين محفوظة على الخادم: تعرض هذه اللوحة إحصاءات عامة فقط، ولا يوجد أي مسار برمجي يتيح للمشرف عرض أو فك تشفير كلمات مرور المستخدمين أو تجزئاتهم.
        </p>
      </div>

      {errorMsg && (
        <div className="alert alert-error" style={{ marginBottom: '16px' }}>
          {errorMsg}
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setActiveTab('users')}
        >
          👥 المستخدمون المسجلون ({users.length})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'messages' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setActiveTab('messages')}
        >
          📬 رسائل تواصل معنا ({messages.length})
          {unreadCount > 0 && (
            <span
              style={{
                background: 'var(--danger)',
                color: '#fff',
                fontSize: '11px',
                borderRadius: '10px',
                padding: '1px 6px',
                marginRight: '6px',
                fontWeight: 700,
              }}
            >
              {unreadCount} جديد
            </span>
          )}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={loadData}
          disabled={loading}
          style={{ marginRight: 'auto' }}
        >
          🔄 تحديث البيانات
        </button>
      </div>

      {activeTab === 'users' ? (
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '14px',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <h1 className="card-title" style={{ margin: 0, border: 'none', padding: 0 }}>
              👥 لوحة تحكم المشرف – إدارة المستخدمين
            </h1>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <span className="badge" style={{ margin: 0 }}>
                إجمالي المسجلين: {users.length}
              </span>
              <span className="badge" style={{ margin: 0 }}>
                إجمالي السجلات المحفوظة: {totalAccounts}
              </span>
            </div>
          </div>

          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: '50px' }}>#</th>
                  <th>اسم المستخدم</th>
                  <th>البريد</th>
                  <th>الدور</th>
                  <th>عدد الحسابات</th>
                  <th>تاريخ الإنشاء</th>
                  <th style={{ width: '100px' }}>إجراء</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} style={{ color: 'var(--muted)', padding: '24px' }}>
                      جارٍ تحميل البيانات من الخادم...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ color: 'var(--muted)', padding: '24px' }}>
                      لا توجد حسابات مسجلة.
                    </td>
                  </tr>
                ) : (
                  users.map((u, i) => {
                    const count = u.accountsCount ?? 0;
                    const canDelete = u.id !== currentUser?.id && u.role !== 'admin';
                    return (
                      <tr key={u.id}>
                        <td style={{ color: 'var(--muted)' }}>{i + 1}</td>
                        <td style={{ fontWeight: 700, color: 'var(--heading)' }}>{u.username}</td>
                        <td>{u.email || '-'}</td>
                        <td>
                          <span
                            className="badge"
                            style={{
                              margin: 0,
                              background: u.role === 'admin' ? 'rgba(56,189,248,0.18)' : undefined,
                              color: u.role === 'admin' ? 'var(--accent)' : undefined,
                            }}
                          >
                            {u.role === 'admin' ? 'مشرف' : 'مستخدم'}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontWeight: 700, color: count > 0 ? 'var(--accent)' : 'inherit' }}>
                            {count}
                          </span>
                        </td>
                        <td style={{ fontSize: '12px', color: 'var(--muted)' }}>
                          {u.createdAt ? new Date(u.createdAt).toLocaleDateString('ar-EG') : 'حديثاً'}
                        </td>
                        <td>
                          {canDelete ? (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => setConfirmDeleteUser(u)}
                            >
                              حذف
                            </button>
                          ) : (
                            <span style={{ fontSize: '12px', color: 'var(--muted)' }}>محمي</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '16px',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div>
              <h1 className="card-title" style={{ margin: 0, border: 'none', padding: 0 }}>
                📬 صندوق رسائل تواصل معنا الواردة
              </h1>
              <p style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
                تُحفظ الرسائل المرسلة من نموذج "تواصل معنا" في قاعدة بيانات الخادم.
              </p>
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: '32px', color: 'var(--muted)' }}>
              جارٍ تحميل الرسائل...
            </div>
          ) : messages.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '36px', color: 'var(--muted)' }}>
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>📭</div>
              <p style={{ fontWeight: 600 }}>لا توجد رسائل واردة حالياً.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {messages.map(msg => (
                <div
                  key={msg.id}
                  style={{
                    background: msg.read ? 'var(--ibg)' : 'rgba(56, 189, 248, 0.06)',
                    border: msg.read ? '1px solid var(--ibr)' : '1px solid var(--accent)',
                    borderRadius: '10px',
                    padding: '16px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      gap: '8px',
                      marginBottom: '8px',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--heading)', margin: 0 }}>
                          {msg.subject}
                        </h3>
                        {!msg.read && (
                          <span
                            className="badge"
                            style={{ background: 'var(--accent)', color: '#fff', fontSize: '10px', padding: '1px 6px', margin: 0 }}
                          >
                            جديد
                          </span>
                        )}
                        {msg.category && (
                          <span className="badge" style={{ fontSize: '11px', margin: 0 }}>
                            {msg.category}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
                        من: <strong style={{ color: 'var(--heading)' }}>{msg.name}</strong> ·{' '}
                        <a
                          href={`mailto:${msg.email}`}
                          style={{ color: 'var(--accent)', direction: 'ltr', display: 'inline-block' }}
                        >
                          {msg.email}
                        </a>
                      </div>
                    </div>

                    <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
                      {new Date(msg.createdAt).toLocaleString('ar-EG')}
                    </span>
                  </div>

                  <div
                    style={{
                      background: 'var(--card)',
                      border: '1px solid var(--ibr)',
                      borderRadius: '8px',
                      padding: '12px 14px',
                      fontSize: '13px',
                      lineHeight: 1.6,
                      color: 'var(--text)',
                      whiteSpace: 'pre-wrap',
                      marginBottom: '12px',
                    }}
                  >
                    {msg.message}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <a
                      href={`mailto:${msg.email}?subject=${encodeURIComponent(`رد على: ${msg.subject}`)}`}
                      className="btn btn-primary btn-sm"
                      style={{ textDecoration: 'none' }}
                      onClick={() => {
                        if (!msg.read) handleMarkRead(msg.id);
                      }}
                    >
                      ✉️ رد عبر البريد
                    </a>
                    <a
                      href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(msg.email)}&su=${encodeURIComponent(`رد على: ${msg.subject}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-info btn-sm"
                      style={{ textDecoration: 'none' }}
                      onClick={() => {
                        if (!msg.read) handleMarkRead(msg.id);
                      }}
                    >
                      فتح Gmail ↗
                    </a>
                    {!msg.read && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleMarkRead(msg.id)}
                      >
                        ✓ تحديد كمقروء
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => setConfirmDeleteMessageId(msg.id)}
                    >
                      🗑️ حذف
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {confirmDeleteUser && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 999,
            padding: '16px',
          }}
        >
          <div className="card" style={{ maxWidth: '420px', width: '100%', textAlign: 'center' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#f87171', marginBottom: '10px' }}>
              تأكيد حذف المستخدم
            </h3>
            <p style={{ fontSize: '14px', color: 'var(--text)', marginBottom: '18px' }}>
              هل أنت متأكد من حذف الحساب <strong>{confirmDeleteUser.username}</strong> وجميع سجلاته المرتبطة نهائياً؟
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => handleDeleteUser(confirmDeleteUser)}
              >
                نعم، احذف
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirmDeleteUser(null)}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteMessageId && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 999,
            padding: '16px',
          }}
        >
          <div className="card" style={{ maxWidth: '400px', width: '100%', textAlign: 'center' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#f87171', marginBottom: '10px' }}>
              تأكيد حذف الرسالة
            </h3>
            <p style={{ fontSize: '14px', color: 'var(--text)', marginBottom: '18px' }}>
              هل أنت متأكد من حذف هذه الرسالة نهائياً؟
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => handleDeleteMessage(confirmDeleteMessageId)}
              >
                نعم، احذف الرسالة
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirmDeleteMessageId(null)}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
