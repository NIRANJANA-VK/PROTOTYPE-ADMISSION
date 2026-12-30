import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Lock,
  Megaphone,
  MessageSquare,
  Search,
  Send,
  X,
} from 'lucide-react';
import { AdminMessage, PortalId } from '../types/admission';
import {
  canPortalSendTo,
  getAllowedPeersForPortal,
  getThreadMessages,
  getTotalUnreadForPortal,
  getUnreadCountForThread,
  isMessageUnreadForPortal,
} from '../utils/messaging';

interface MessagingDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activePortal: PortalId;
  collegeName: string;
  messages: AdminMessage[];
  onSendMessage: (
    senderPortal: PortalId,
    recipientPortal: PortalId | 'ALL',
    subject: string,
    body: string,
    priority: 'Normal' | 'Urgent'
  ) => void;
  onMarkThreadRead: (portal: PortalId, peer: PortalId | 'ALL') => void;
  onMarkAllReadForPortal: (portal: PortalId) => void;
}

export const MessagingDrawer: React.FC<MessagingDrawerProps> = ({
  isOpen,
  onClose,
  activePortal,
  collegeName,
  messages,
  onSendMessage,
  onMarkThreadRead,
  onMarkAllReadForPortal,
}) => {
  const allowedPeers = useMemo(
    () => getAllowedPeersForPortal(activePortal),
    [activePortal]
  );

  const [selectedPeer, setSelectedPeer] = useState<PortalId | 'ALL'>(
    activePortal === 'DASHBOARD' ? 'ALL' : 'ADMISSION'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<'Normal' | 'Urgent'>('Normal');
  const [error, setError] = useState('');

  // Keep selected thread valid when switching portals
  useEffect(() => {
    if (selectedPeer !== 'ALL' && !allowedPeers.includes(selectedPeer)) {
      setSelectedPeer(allowedPeers[0] ?? 'ALL');
    }
    setSearchQuery('');
    setError('');
  }, [activePortal, allowedPeers, selectedPeer]);

  // Auto-mark opened thread messages as read
  useEffect(() => {
    if (!isOpen) return;
    const unread = getUnreadCountForThread(messages, activePortal, selectedPeer);
    if (unread > 0) {
      onMarkThreadRead(activePortal, selectedPeer);
    }
  }, [isOpen, activePortal, selectedPeer, messages, onMarkThreadRead]);

  if (!isOpen) return null;

  const totalUnread = getTotalUnreadForPortal(messages, activePortal);
  const threadMessages = getThreadMessages(messages, activePortal, selectedPeer);
  const filteredMessages = threadMessages.filter((msg) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      msg.subject.toLowerCase().includes(q) ||
      msg.body.toLowerCase().includes(q) ||
      msg.senderPortal.toLowerCase().includes(q)
    );
  });

  const canComposeInThread = canPortalSendTo(activePortal, selectedPeer);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canComposeInThread) {
      setError('You do not have permission to send messages in this channel.');
      return;
    }
    if (!body.trim()) {
      setError('Please enter a message before sending.');
      return;
    }
    const finalSubject =
      subject.trim() ||
      (selectedPeer === 'ALL'
        ? 'Super Admin Broadcast Announcement'
        : `${activePortal} → ${selectedPeer} Update`);
    onSendMessage(activePortal, selectedPeer, finalSubject, body.trim(), priority);
    setSubject('');
    setBody('');
    setError('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="messaging-drawer-title"
    >
      <div className="flex h-full w-full max-w-4xl flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="h-5 w-5 text-[#1E3A8A]" />
            <div>
              <h2
                id="messaging-drawer-title"
                className="font-display text-sm font-bold text-slate-900"
              >
                Role-Isolated Admin Messaging Channel
              </h2>
              <p className="text-xs text-slate-500">
                Active Portal:{' '}
                <strong className="font-mono text-[#1E3A8A]">{activePortal}</strong> ·{' '}
                {collegeName}
                {totalUnread > 0 && (
                  <span className="ml-2 font-mono font-semibold text-red-600">
                    ({totalUnread} unread)
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onMarkAllReadForPortal(activePortal)}
              className="flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <CheckCheck className="h-3.5 w-3.5 text-emerald-700" />
              <span>Mark All Read</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Messaging Channel"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Split Matrix View: Thread Sidebar | Active Conversation */}
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          {/* Left Thread Sidebar */}
          <aside className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-slate-50/70 sm:w-64 sm:border-r sm:border-b-0">
            <div className="border-b border-slate-200 px-3.5 py-2.5 text-[11px] font-semibold tracking-wider text-slate-500">
              {activePortal === 'DASHBOARD'
                ? 'BROADCAST + ALL 8 ADMINS'
                : activePortal === 'ADMISSION'
                ? 'BROADCAST + 8 CHANNELS'
                : 'STRICTLY ISOLATED CHANNELS'}
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {/* Broadcast Announcements Thread */}
              {(() => {
                const isSelected = selectedPeer === 'ALL';
                const unread = getUnreadCountForThread(messages, activePortal, 'ALL');
                const thread = getThreadMessages(messages, activePortal, 'ALL');
                const latest = thread[thread.length - 1];
                return (
                  <button
                    type="button"
                    onClick={() => setSelectedPeer('ALL')}
                    className={`flex w-full flex-col rounded-md border px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                        : 'border-transparent bg-white text-slate-800 hover:border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold">
                        <Megaphone className="h-3.5 w-3.5 shrink-0" />
                        <span>Broadcasts (ALL)</span>
                      </span>
                      {unread > 0 && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                            isSelected ? 'bg-white text-[#1E3A8A]' : 'bg-red-600 text-white'
                          }`}
                        >
                          {unread}
                        </span>
                      )}
                    </div>
                    <span
                      className={`mt-0.5 truncate text-[11px] ${
                        isSelected ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {latest ? latest.subject : 'No announcements yet'}
                    </span>
                  </button>
                );
              })()}

              <div className="px-2 pt-2 text-[10px] font-semibold tracking-wider text-slate-400">
                1-TO-1 PRIVATE THREADS ({allowedPeers.length})
              </div>

              {allowedPeers.map((peer) => {
                const isSelected = selectedPeer === peer;
                const unread = getUnreadCountForThread(messages, activePortal, peer);
                const thread = getThreadMessages(messages, activePortal, peer);
                const latest = thread[thread.length - 1];
                return (
                  <button
                    key={peer}
                    type="button"
                    onClick={() => setSelectedPeer(peer)}
                    className={`flex w-full flex-col rounded-md border px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white'
                        : 'border-transparent bg-white text-slate-800 hover:border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-mono text-xs font-bold">
                        <Lock
                          className={`h-3 w-3 shrink-0 ${
                            isSelected ? 'text-blue-200' : 'text-slate-400'
                          }`}
                        />
                        <span>{peer}</span>
                      </span>
                      {unread > 0 && (
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                            isSelected ? 'bg-white text-[#1E3A8A]' : 'bg-red-600 text-white'
                          }`}
                        >
                          {unread}
                        </span>
                      )}
                    </div>
                    <span
                      className={`mt-0.5 truncate text-[11px] ${
                        isSelected ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {latest ? latest.body : 'No messages yet'}
                    </span>
                  </button>
                );
              })}
            </div>

            {activePortal !== 'DASHBOARD' && activePortal !== 'ADMISSION' && (
              <div className="border-t border-slate-200 bg-white px-3 py-2 text-[10px] leading-snug text-slate-500">
                Channel privacy enforced: <strong className="font-mono">{activePortal}</strong>{' '}
                cannot access threads belonging to other departments.
              </div>
            )}
          </aside>

          {/* Right Conversation Pane */}
          <div className="flex min-h-0 flex-1 flex-col bg-white">
            {/* Thread Header + History Search */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  {selectedPeer === 'ALL' ? (
                    <>
                      <Megaphone className="h-3.5 w-3.5 text-[#1E3A8A]" />
                      <span>Broadcast Announcements — All 8 Admin Portals</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5 text-emerald-700" />
                      <span className="font-mono">
                        {activePortal} ↔ {selectedPeer}
                      </span>
                      <span className="font-normal text-slate-500">(Private 1-to-1)</span>
                    </>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  {threadMessages.length} message{threadMessages.length === 1 ? '' : 's'} ·
                  Instant live sync
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search this channel..."
                  aria-label="Search channel message history"
                  className="w-48 rounded-md border border-slate-300 bg-white py-1 pr-2.5 pl-8 text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                />
              </div>
            </div>

            {/* Messages List */}
            <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/50 p-5">
              {filteredMessages.length === 0 ? (
                <div className="rounded-md border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                  {searchQuery.trim()
                    ? 'No messages match your search query in this channel.'
                    : selectedPeer === 'ALL'
                    ? 'No broadcast announcements posted yet.'
                    : `No messages in the private ${activePortal} ↔ ${selectedPeer} thread yet.`}
                </div>
              ) : (
                filteredMessages.map((msg) => {
                  const isMine = msg.senderPortal === activePortal;
                  const isUnread = isMessageUnreadForPortal(msg, activePortal);
                  const readByPeer =
                    selectedPeer !== 'ALL' &&
                    isMine &&
                    msg.readBy.includes(selectedPeer);

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`w-full max-w-lg rounded-lg border px-4 py-3 ${
                          isMine
                            ? 'border-blue-200 bg-blue-50/60'
                            : isUnread
                            ? 'border-[#1E3A8A] bg-white'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-[#1E3A8A]">
                              {msg.senderPortal}
                            </span>
                            {msg.priority === 'Urgent' && (
                              <span className="rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-700">
                                Urgent
                              </span>
                            )}
                            {isUnread && (
                              <span className="rounded bg-blue-100 px-1.5 py-0.5 font-semibold text-[#1E3A8A]">
                                New
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 font-mono text-slate-400">
                            <span>
                              {new Date(msg.createdAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {isMine &&
                              (readByPeer || msg.recipientPortal === 'ALL' ? (
                                <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Check className="h-3.5 w-3.5 text-slate-400" />
                              ))}
                          </div>
                        </div>

                        <h3 className="mt-1 font-display text-xs font-bold text-slate-900">
                          {msg.subject}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {msg.body}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Compose Form (Restricted by RBAC Matrix) */}
            {canComposeInThread ? (
              <form
                onSubmit={handleSend}
                className="space-y-2.5 border-t border-slate-200 bg-white p-4"
              >
                {error && (
                  <div className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
                    {error}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={
                      selectedPeer === 'ALL'
                        ? 'Announcement subject (optional)...'
                        : `Subject for ${selectedPeer} (optional)...`
                    }
                    aria-label="Message Subject"
                    className="min-w-[200px] flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                  />
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as 'Normal' | 'Urgent')}
                    aria-label="Message Priority"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>

                <div className="flex gap-2">
                  <textarea
                    rows={2}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder={
                      selectedPeer === 'ALL'
                        ? 'Broadcast announcement from DASHBOARD to all 8 admin portals...'
                        : `Write a private message from ${activePortal} to ${selectedPeer}...`
                    }
                    aria-label="Message Body"
                    className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#1E3A8A] focus:outline-hidden"
                  />
                  <button
                    type="submit"
                    className="flex items-center gap-1.5 self-end rounded-md bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900 whitespace-nowrap shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{selectedPeer === 'ALL' ? 'Broadcast' : 'Send'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-center gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
                <Lock className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  Broadcast announcements are read-only here. Only{' '}
                  <strong className="font-mono text-slate-800">DASHBOARD</strong> (Super Admin) can
                  post to all 8 admin portals.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
