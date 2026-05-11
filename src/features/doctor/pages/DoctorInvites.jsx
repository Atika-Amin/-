import React, { useEffect, useState } from "react";
import { socket } from "../../../rtm/socket";

const API = import.meta.env.VITE_API_BASE || "";

export default function DoctorInvites() {
  const auth =
    JSON.parse(
      localStorage.getItem("auth") ||
        sessionStorage.getItem("auth") ||
        "null"
    ) || null;

  const token = localStorage.getItem("token") || auth?.token || "";

  const DOCTOR_ID =
    auth?.user?.role === "doctor"
      ? auth?.user?.id || auth?.user?.doctor_id || auth?.doctor_id || auth?.profile?.doctor_id
      : null;

  const [list, setList] = useState([]);
  const [err, setErr] = useState("");
  const [okMsg, setOkMsg] = useState("");

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const load = async () => {
    if (!DOCTOR_ID) return;

    setErr("");
    setOkMsg("");

    try {
      const r = await fetch(
        `${API}/api/linking/invites?doctor_user_id=${DOCTOR_ID}`,
        { headers }
      );

      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "লোড ব্যর্থ");

      setList(j.data || []);
    } catch (e) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    if (!DOCTOR_ID) return;

    const onConnect = () =>
      socket.emit("auth", { type: "doctor", id: DOCTOR_ID });

    socket.on("connect", onConnect);
    socket.on("invite:new", load);

    if (socket.connected) onConnect();

    load();

    return () => {
      socket.off("connect", onConnect);
      socket.off("invite:new", load);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [DOCTOR_ID]);

  const respond = async (invite_id, action) => {
    setErr("");
    setOkMsg("");

    try {
      const r = await fetch(`${API}/api/linking/respond`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
        body: JSON.stringify({ invite_id, action }),
      });

      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "আপডেট ব্যর্থ");

      setOkMsg(
        action === "accept"
          ? "আপনি ইনভাইট গ্রহণ করেছেন"
          : "আপনি ইনভাইট বাতিল করেছেন"
      );

      await load();
    } catch (e) {
      setErr(e.message);
    }
  };

  if (!DOCTOR_ID) {
    return (
      <div className="p-6">
        <p className="text-red-600 text-sm">
          ডাক্তার অ্যাকাউন্ট দিয়ে লগইন করুন
        </p>
      </div>
    );
  }

  return (
    <div className="p-6">
      <h2 className="text-xl font-bold mb-3">হাসপাতাল ইনভাইট</h2>

      {err && <p className="text-red-600 text-sm">{err}</p>}
      {okMsg && <p className="text-green-600 text-sm">{okMsg}</p>}

      <ul className="mt-3 space-y-3">
        {list.map((i) => (
          <li
            key={i.id}
            className="p-4 rounded-xl border bg-white flex items-center justify-between"
          >
            <div>
              <div className="font-semibold">
                {i.hospital_name || `Hospital #${i.hospital_id}`} — {i.status}
              </div>
              <div className="text-sm opacity-80">{i.message || "—"}</div>
            </div>

            <div className="flex gap-2">
              {i.status === "pending" ? (
                <>
                  <button
                    className="px-3 py-1.5 rounded-full bg-green-600 text-white"
                    onClick={() => respond(i.id, "accept")}
                  >
                    গ্রহণ
                  </button>

                  <button
                    className="px-3 py-1.5 rounded-full bg-red-600 text-white"
                    onClick={() => respond(i.id, "decline")}
                  >
                    বাতিল
                  </button>
                </>
              ) : (
                <span className="text-sm">{i.status}</span>
              )}
            </div>
          </li>
        ))}

        {list.length === 0 && (
          <li className="text-sm opacity-75">কোনো ইনভাইট নেই</li>
        )}
      </ul>
    </div>
  );
}