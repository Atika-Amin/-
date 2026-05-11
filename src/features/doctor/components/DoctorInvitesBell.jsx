// src/components/DoctorInvitesBell.jsx
import { useEffect, useState, useCallback } from "react";
import { socket } from "../../../rtm/socket";

const API = import.meta.env.VITE_API_BASE || "";

export default function DoctorInvitesBell({ doctorId, token }) {
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [invites, setInvites] = useState([]);

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const fetchCount = useCallback(async () => {
    if (!doctorId) return;
    try {
      const r = await fetch(
        `${API}/api/doctor/invites/count?doctor_user_id=${doctorId}`,
        { headers }
      );
      const j = await r.json();
      if (j?.ok) setCount(Number(j.pending || 0));
    } catch {}
  }, [doctorId, token]);

  const fetchInvites = useCallback(async () => {
    if (!doctorId) return;
    setLoading(true);
    try {
      const r = await fetch(
        `${API}/api/doctor/invites?doctor_user_id=${doctorId}&status=pending`,
        { headers }
      );
      const j = await r.json();
      if (j?.ok) setInvites(j.data || []);
    } catch {
      setInvites([]);
    } finally {
      setLoading(false);
    }
  }, [doctorId, token]);

  useEffect(() => {
    if (!doctorId) return;
    fetchCount();

    const refetch = () => fetchCount();
    const onAuthed = refetch;

    socket.on("authed", onAuthed);
    socket.on("invite:new", refetch);
    socket.on("notification:new", refetch);

    return () => {
      socket.off("authed", onAuthed);
      socket.off("invite:new", refetch);
      socket.off("notification:new", refetch);
    };
  }, [doctorId, fetchCount]);

  useEffect(() => {
    if (open) fetchInvites();
  }, [open, fetchInvites]);

  async function respond(inviteId, action) {
    try {
      const r = await fetch(`${API}/api/doctor/invites/${inviteId}/respond`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify({ action }),
      });

      const j = await r.json();
      if (j?.ok) {
        setInvites((xs) => xs.filter((x) => x.id !== inviteId));
        setCount((c) => Math.max(0, c - 1));
      } else {
        console.warn(j?.error || "Failed");
      }
    } catch (e) {
      console.warn(e);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        title="হাসপাতাল আমন্ত্রণ"
        className="relative px-3 py-2 rounded-full hover:bg-white/10 focus:outline-none"
        onClick={() => setOpen((v) => !v)}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className="w-6 h-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 01-3.46 0" />
        </svg>

        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 text-xs font-bold rounded-full bg-red-500 text-white">
            {count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-auto rounded-xl shadow-lg ring-1 ring-black/10 bg-white z-50">
          <div className="px-4 py-3 border-b">
            <div className="font-semibold text-gray-900">হাসপাতাল আমন্ত্রণ</div>
            <div className="text-xs text-gray-500">মোট অপেক্ষমান: {count}</div>
          </div>

          {loading ? (
            <div className="px-4 py-6 text-center text-sm text-gray-600">
              লোড হচ্ছে…
            </div>
          ) : invites.length === 0 ? (
            <div className="px-4 py-6 text-center text-sm text-gray-600">
              কোনো নতুন আমন্ত্রণ নেই
            </div>
          ) : (
            <ul className="divide-y">
              {invites.map((inv) => (
                <li key={`${inv._src || inv.src}-${inv.id}`} className="px-4 py-3">
                  <div className="text-sm font-medium text-gray-900">
                    {inv.hospital_name || `Hospital #${inv.hospital_id}`}
                  </div>

                  {inv.message && (
                    <div className="text-xs text-gray-600 mt-0.5">
                      {inv.message}
                    </div>
                  )}

                  <div className="mt-2 flex gap-2">
                    <button
                      className="px-3 py-1.5 rounded-full bg-emerald-600 text-white text-xs hover:opacity-90"
                      onClick={() => respond(inv.id, "Accepted")}
                    >
                      গ্রহণ
                    </button>

                    <button
                      className="px-3 py-1.5 rounded-full bg-rose-600 text-white text-xs hover:opacity-90"
                      onClick={() => respond(inv.id, "Declined")}
                    >
                      প্রত্যাখ্যান
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="px-4 py-2 border-t flex items-center justify-between">
            <button
              className="text-xs text-gray-600 hover:text-gray-900"
              onClick={fetchInvites}
            >
              রিফ্রেশ
            </button>

            <button
              className="text-xs text-gray-600 hover:text-gray-900"
              onClick={() => setOpen(false)}
            >
              বন্ধ
            </button>
          </div>
        </div>
      )}
    </div>
  );
}