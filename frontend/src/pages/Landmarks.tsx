// All nine featured heritage locations.
import LandmarkCard from "../components/LandmarkCard";
import { api } from "../api/client";
import { useFetch } from "../hooks/useFetch";
import { useLanguage } from "../i18n";

export default function Landmarks() {
  const { t } = useLanguage();
  const { data: landmarks, loading, error } = useFetch(() => api.getLandmarks(), []);

  return (
    <div>
      <div className="page-header">
        <h1>{t("featuredLocations")}</h1>
        <p>{t("homeIntro")}</p>
      </div>
      {loading && <p className="text-soft">{t("loading")}</p>}
      {error && <p className="text-soft">{t("error")}</p>}
      {landmarks && (
        <div className="grid grid-3">
          {landmarks.map((landmark) => (
            <LandmarkCard key={landmark.slug} landmark={landmark} />
          ))}
        </div>
      )}
    </div>
  );
}