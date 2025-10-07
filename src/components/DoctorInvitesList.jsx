import React, { useEffect, useState } from "react";

const API = import.meta.env.VITE_API_BASE || "";

export default function DoctorInvitesList() {
  const auth =
    JSON.parse(localStorage.getItem("auth") || sessionStorage.getItem("auth") || "null") || null;
  const token = localStorage.getItem("token") || auth?.token || "";
  const DOCTOR_ID = auth?.user?.role === "doctor" ? auth?.user?.id : auth?.doctor_id;

  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const [invites, setInvites] = useState([]);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(null);

  const fetchInvites = async () => {
    if (!DOCTOR_ID) return;
    setLoading(true);
    try {
      const url = `${API}/api/doctor/invites?doctor_user_id=${encodeURIComponent(DOCTOR_ID)}&status=pending`;
      const r = await fetch(url, { headers });
      const j = await r.json();
      setInvites(j?.ok && Array.isArray(j.data) ? j.data : []);
    } catch {
      setInvites([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvites();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [DOCTOR_ID]);

  const acceptInvite = async (inviteId) => {
    if (!inviteId) return;
    setActing(inviteId);
    try {
      // 🔴 This calls the server endpoint that UPSERTs into `hospital_doctors`
      const r = await fetch(`${API}/api/doctor/invites/${inviteId}/accept`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...headers },
      });
      const j = await r.json();
      if (!j?.ok) throw new Error(j?.error || "accept failed");
      // remove from local list
      setInvites((list) => list.filter((x) => x.id !== inviteId));
      // server emits "invite:accepted" to hospital socket — dashboard will update
    } catch (e) {
      console.warn("acceptInvite error", e);
      alert("Failed to accept invite");
    } finally {
      setActing(null);
    }
  };

  const declineInvite = async (inviteId) => {
    if (!inviteId) return;
    setActing(inviteId);
    try {
      await fetch(`${API}/api/doctor/invites/${inviteId}/decline`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...headers },
      });
      setInvites((list) => list.filter((x) => x.id !== inviteId));
    } catch {
      alert("Failed to decline");
    } finally {
      setActing(null);
    }
  };

  return (
    <div className="space-y-3">
      <h3 className="font-semibold">Pending Hospital Invites</h3>
      {loading ? (
        <div>Loading…</div>
      ) : invites.length === 0 ? (
        <div>No pending invites</div>
      ) : (
        invites.map((i) => (
          <div key={i.id} className="p-3 border rounded-lg flex items-center justify-between">
            <div>
              <div className="font-medium">{i.hospital_name || `Hospital #${i.hospital_id}`}</div>
              <div className="text-xs text-gray-600 mt-0.5">Message: {i.message || "-"}</div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => declineInvite(i.id)}
                disabled={acting === i.id}
                className="px-3 py-1.5 rounded-full bg-gray-200 hover:bg-gray-300 text-sm disabled:opacity-60"
              >
                {acting === i.id ? "Declining…" : "Decline"}
              </button>
              <button
                onClick={() => acceptInvite(i.id)}
                disabled={acting === i.id}
                className="px-3 py-1.5 rounded-full bg-blue-700 text-white hover:bg-blue-800 text-sm disabled:opacity-60"
              >
                {acting === i.id ? "Accepting…" : "Accept"}
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
