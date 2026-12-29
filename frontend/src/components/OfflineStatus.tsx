// Online/offline indicator for the walking and download screens.
import { useEffect, useState } from "react";

export default function OfflineStatus() {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  return (
    <span className={`offline-dot ${online ? "" : "offline"}`} title={online ? "Online" : "Airplane / offline mode"}>
      {online ? "Online" : "Offline"}
    </span>
  );
}