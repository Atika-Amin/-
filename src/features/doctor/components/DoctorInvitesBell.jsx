// src/features/doctor/components/DoctorInvitesBell.jsx
// src/features/doctor/components/DoctorInvitesBell.jsx
import { useCallback, useEffect, useState } from "react";
import { socket } from "../../../rtm/socket";

const API = import.meta.env.VITE_API_BASE || "";

export default function DoctorInvitesBell({ doctorId, token }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [invites, setInvites] = useState([]);
  const [respondingId, setRespondingId] = useState(null);

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const count = invites.length;

  const fetchInvites = useCallback(async () => {
    if (!doctorId) return;

    setLoading(true);

    try {
      const r = await fetch(
        `${API}/api/doctor/invites?doctor_user_id=${doctorId}&status=pending`,
        { headers }
      );

      const j = await r.json();

      if (j?.ok) {
        setInvites(j.data || []);
      } else {
        setInvites([]);
      }
    } catch (e) {
      console.error("Doctor invites load failed:", e);
      setInvites([]);
    } finally {
      setLoading(false);
    }
  }, [doctorId, token]);

  useEffect(() => {
    fetchInvites();

    const refetch = () => {
      fetchInvites();
    };

    socket.on("authed", refetch);
    socket.on("invite:new", refetch);
    socket.on("notification:new", refetch);
    socket.on("invite:accepted", refetch);
    socket.on("invite:declined", refetch);

    return () => {
      socket.off("authed", refetch);
      socket.off("invite:new", refetch);
      socket.off("notification:new", refetch);
      socket.off("invite:accepted", refetch);
      socket.off("invite:declined", refetch);
    };
  }, [fetchInvites]);

  const toggleOpen = () => {
    setOpen((prev) => !prev);
  };

  const respond = async (inviteId, action) => {
    setRespondingId(inviteId);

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
        setInvites((list) =>
          list.filter((x) => String(x.id) !== String(inviteId))
        );
      } else {
        alert(j?.error || "রেসপন্স পাঠানো যায়নি");
      }
    } catch (e) {
      console.error("Invite response failed:", e);
      alert("Server error");
    } finally {
      setRespondingId(null);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        title="হাসপাতাল আমন্ত্রণ"
        onClick={toggleOpen}
        className="relative"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 006 14h12a1 1 0 00.707-1.707L18 11.586V8a6 6 0 00-6-6z" />
          <path d="M8 15a4 4 0 008 0H8z" />
        </svg>

        {count > 0 && (
          <span className="absolute -top-1 -right-2 min-w-[17px] h-[17px] px-1 flex items-center justify-center text-[9px] font-bold bg-red-500 text-white rounded-full">
            {count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-3 w-96 max-h-[28rem] overflow-hidden bg-[#CAD3D2] text-[#0E5F85] rounded-3xl shadow-2xl ring-1 ring-black/5 z-50">
          <div className="px-4 py-3 border-b border-[#0E5F85]/15 flex items-center justify-between">
            <div>
              <div className="font-semibold text-[#0E5F85]">
                হাসপাতাল আমন্ত্রণ
              </div>
              <div className="text-xs text-[#2C4D5F]">
                {count > 0
                  ? `${count}টি অপেক্ষমাণ আমন্ত্রণ`
                  : "কোনো অপেক্ষমাণ আমন্ত্রণ নেই"}
              </div>
            </div>

            <button
              onClick={fetchInvites}
              className="text-xs text-[#0E5F85] hover:underline font-semibold"
            >
              রিফ্রেশ
            </button>
          </div>

          <ul className="divide-y divide-[#0E5F85]/10 max-h-[360px] overflow-y-auto custom-scroll">
            {loading ? (
              <li className="p-4 text-sm text-gray-500">লোড হচ্ছে…</li>
            ) : invites.length === 0 ? (
              <li className="p-4 text-sm text-gray-500">
                কোনো নতুন আমন্ত্রণ নেই
              </li>
            ) : (
              invites.map((inv) => (
                <li
                  key={`${inv._src || inv.src || "invite"}-${inv.id}`}
                  className="p-4 bg-white/55 hover:bg-white/75 transition"
                >
                  <div className="font-medium text-[#0E5F85]">
                    {inv.hospital_name || `Hospital #${inv.hospital_id}`}
                  </div>

                  {inv.message && (
                    <div className="text-sm text-gray-600 mt-0.5">
                      {inv.message}
                    </div>
                  )}

                  <div className="text-xs text-[#2C4D5F] mt-1">
                    স্ট্যাটাস: {inv.status || "Pending"}
                  </div>

                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => respond(inv.id, "Accepted")}
                      disabled={String(respondingId) === String(inv.id)}
                      className="px-3 py-1.5 rounded-full bg-green-600 hover:bg-green-700 text-white text-sm disabled:opacity-50"
                    >
                      গ্রহণ
                    </button>

                    <button
                      onClick={() => respond(inv.id, "Declined")}
                      disabled={String(respondingId) === String(inv.id)}
                      className="px-3 py-1.5 rounded-full bg-red-500 hover:bg-red-600 text-white text-sm disabled:opacity-50"
                    >
                      প্রত্যাখ্যান
                    </button>
                  </div>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}