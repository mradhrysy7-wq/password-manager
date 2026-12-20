import React, { useState } from 'react';
import { User, AppAccount, ViewState, ContactMessage } from '../types';
import { getContactMessages, deleteContactMessage, markContactMessageAsRead } from '../utils/storage';

interface AdminViewProps {
  currentUser: User | null;
  users: User[];
  accounts: AppAccount[];
  onNavigate: (view: ViewState) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  currentUser,
  users,
  accounts,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<'users' | 'messages'>('users');
  const [messages, setMessages] = useState<ContactMessage[]>(() => getContactMessages());

  const isAdmin = currentUser && (currentUser.username.toLowerCase() === 'admin' || currentUser.username.toLowerCase() === 'morad');

  if (!isAdmin) {
    return (
      <main className="wrap">
        <div className="card">
          <p style={{ color: 'var(--danger)', fontWeight: 700 }}>⛔ غير مسموح. هذه الصفحة مخصصة للمشرفين فقط.</p>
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

  const handleDeleteMessage = (id: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذه الرسالة؟')) {
      deleteContactMessage(id);
      setMessages(getContactMessages());
    }
  };

  const handleToggleRead = (id: string) => {
    markContactMessageAsRead(id);
    setMessages(getContactMessages());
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

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <button
          type="button"
          className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setActiveTab('users')}
        >
          👥 المستخدمين المسجلين ({users.length})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'messages' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => {
            setActiveTab('messages');
            setMessages(getContactMessages());
          }}
          style={{ position: 'relative' }}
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
      </div>

      {activeTab === 'users' ? (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
            <h1 className="card-title" style={{ margin: 0, border: 'none', padding: 0 }}>
              👥 لوحة تحكم المشرف – إدارة المستخدمين
            </h1>
            <span className="badge" style={{ margin: 0 }}>
              إجمالي المسجلين: {users.length}
            </span>
          </div>

          <div className="tbl-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: '60px' }}>#</th>
                  <th>اسم المستخدم</th>
                  <th>البريد</th>
                  <th>عدد الحسابات المحفوظة</th>
                  <th>تاريخ الإنشاء</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ color: 'var(--muted)', padding: '24px' }}>
                      لا توجد حسابات مسجلة.
                    </td>
                  </tr>
                ) : (
                  users.map((u, i) => {
                    const userAccountsCount = accounts.filter(a => a.userId === u.id).length;
                    return (
                      <tr key={u.id}>
                        <td style={{ color: 'var(--muted)' }}>{i + 1}</td>
                        <td style={{ fontWeight: 700, color: 'var(--heading)' }}>{u.username}</td>
                        <td>{u.email || '-'}</td>
                        <td>
                          <span style={{ fontWeight: 700, color: userAccountsCount > 0 ? 'var(--accent)' : 'inherit' }}>
                            {userAccountsCount}
                          </span>
                        </td>
                        <td style={{ fontSize: '12px', color: 'var(--muted)' }}>
                          {u.createdAt ? new Date(u.createdAt).toLocaleDateString('ar-EG') : 'حديثاً'}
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h1 className="card-title" style={{ margin: 0, border: 'none', padding: 0 }}>
                📬 صندوق رسائل تواصل معنا الواردة
              </h1>
              <p style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
                تُحفظ جميع الرسائل المرسلة من نموذج "تواصل معنا" مباشرة هنا حتى لا تفقد أي استفسار
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setMessages(getContactMessages())}
            >
              🔄 تحديث الرسائل
            </button>
          </div>

          {messages.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '36px', color: 'var(--muted)' }}>
              <div style={{ fontSize: '32px', marginBottom: '8px' }}>📭</div>
              <p style={{ fontWeight: 600 }}>لا توجد رسائل واردة حالياً.</p>
              <p style={{ fontSize: '12px', marginTop: '4px' }}>
                أي رسالة يرسلها الزائر عبر صفحة تواصل معنا ستظهر هنا فوراً.
              </p>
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
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--heading)' }}>
                          {msg.subject}
                        </h3>
                        {!msg.read && (
                          <span className="badge" style={{ background: 'var(--accent)', color: '#fff', fontSize: '10px', padding: '1px 6px' }}>
                            جديد
                          </span>
                        )}
                        {msg.category && (
                          <span className="badge" style={{ fontSize: '11px' }}>
                            {msg.category}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '4px' }}>
                        من: <strong style={{ color: 'var(--heading)' }}>{msg.name}</strong> ·{' '}
                        <a href={`mailto:${msg.email}`} style={{ color: 'var(--accent)', direction: 'ltr', display: 'inline-block' }}>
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
                      href={`mailto:${msg.email}?subject=${encodeURIComponent(`رد على: ${msg.subject}`)}&body=${encodeURIComponent(`مرحباً ${msg.name}،\n\nشكراً لتواصلك مع مدير الحسابات الشامل بخصوص:\n"${msg.message}"\n\n---\n`)}`}
                      className="btn btn-primary btn-sm"
                      style={{ textDecoration: 'none' }}
                      onClick={() => handleToggleRead(msg.id)}
                    >
                      ✉️ رد عبر البريد
                    </a>
                    <a
                      href={`https://mail.google.com/mail/?view=cm&fs=1&to=${msg.email}&su=${encodeURIComponent(`رد على: ${msg.subject}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-info btn-sm"
                      style={{ textDecoration: 'none' }}
                      onClick={() => handleToggleRead(msg.id)}
                    >
                      فتح Gmail ↗
                    </a>
                    {!msg.read && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleToggleRead(msg.id)}
                      >
                        ✓ تحديد كمقروء
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteMessage(msg.id)}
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
    </main>
  );
};
