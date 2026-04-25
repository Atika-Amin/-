// src/components/HospitalNotificationBell.jsx
import { useEffect, useRef, useState } from "react";
import { socket } from "../../../rtm/socket";
const API = import.meta.env.VITE_API_BASE || "";

export default function HospitalNotificationBell({ hospitalId, token }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [marking, setMarking] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const ref = useRef(null);
  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const fetchNotifications = async () => {
    if (!hospitalId) return;
    setLoading(true);
    try {
      const url = `${API}/api/hospital/notifications?hospital_id=${encodeURIComponent(hospitalId)}&unread=1`;
      const r = await fetch(url, { headers });
      const j = await r.json();
      setNotifications(j?.ok && Array.isArray(j.data) ? j.data : []);
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (hospitalId) fetchNotifications(); }, [hospitalId]);

  // 🔔 refetch on any relevant socket ping
  useEffect(() => {
    const onNudge = () => fetchNotifications();
    socket.on("notification:new", onNudge);
    socket.on("invite:accepted", onNudge);
    socket.on("invite:declined", onNudge);
    return () => {
      socket.off("notification:new", onNudge);
      socket.off("invite:accepted", onNudge);
      socket.off("invite:declined", onNudge);
    };
  }, []);

  useEffect(() => {
    const onDocClick = (e) => { if (open && ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const markRead = async (id) => {
    setMarking(id);
    try {
      await fetch(`${API}/api/hospital/notifications/${id}/read`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...headers },
      });
      setNotifications((list) => list.filter((x) => x.id !== id));
    } finally {
      setMarking(null);
    }
  };

  const count = notifications.length;

  return (
    <div className="relative" ref={ref}>
      <button
        className="relative p-2 rounded-full hover:bg-white/10"
        aria-label="Notifications"
        onClick={() => { const n = !open; setOpen(n); if (n) fetchNotifications(); }}
      >
        {/* bell icon */}
        <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 006 14h12a1 1 0 00.707-1.707L18 11.586V8a6 6 0 00-6-6z" />
          <path d="M8 15a4 4 0 008 0H8z" />
        </svg>
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 px-1.5 py-0.5 text-[10px] font-medium bg-red-600 text-white rounded-full">
            {count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-96 max-h-[28rem] overflow-auto bg-white text-gray-800 rounded-xl shadow-xl ring-1 ring-black/10 z-50">
          <div className="px-3 py-2 border-b flex items-center justify-between">
            <div className="font-semibold">নোটিফিকেশন</div>
            <button className="text-xs text-blue-600 hover:underline disabled:opacity-50" onClick={fetchNotifications} disabled={loading}>
              {loading ? "লোড হচ্ছে…" : "রিফ্রেশ"}
            </button>
          </div>
          <ul className="divide-y">
            {notifications.length === 0 ? (
              <li className="p-3 text-sm text-gray-500">কোনো নতুন নোটিফিকেশন নেই</li>
            ) : notifications.map((n) => (
              <li key={n.id} className="p-3">
                <div className="font-medium">{n.title}</div>
                {n.body && <div className="text-sm text-gray-600 mt-0.5">{n.body}</div>}
                <div className="mt-2">
                  <button
                    className="px-3 py-1.5 rounded-full bg-gray-200 hover:bg-gray-300 text-sm disabled:opacity-60"
                    onClick={() => markRead(n.id)}
                    disabled={marking === n.id}
                  >
                    {marking === n.id ? "চিহ্নিত হচ্ছে…" : "পড়া হয়েছে চিহ্নিত করুন"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
