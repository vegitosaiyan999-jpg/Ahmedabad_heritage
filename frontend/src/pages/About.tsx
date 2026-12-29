// About Ahmedabad — heritage, architecture, cultural identity and UNESCO
// recognition, plus visitor preparation tips.
import { Link } from "react-router-dom";

import LandmarkCard from "../components/LandmarkCard";
import { api } from "../api/client";
import { useFetch } from "../hooks/useFetch";
import { useLanguage } from "../i18n";

export default function About() {
  const { t } = useLanguage();
  const { data: landmarks } = useFetch(() => api.getLandmarks(), []);

  return (
    <div>
      <div className="page-header">
        <h1>{t("aboutAhmedabad")}</h1>
        <span className="badge badge-success mb-2">{t("unescoRecognition")}</span>
        <p>{t("aboutAhmedabadBody")}</p>
      </div>

      <section className="walk-section">
        <h3>{t("aboutProject")}</h3>
        <p>{t("aboutProjectBody")}</p>
      </section>

      <section className="walk-section">
        <h3>{t("visitorPreparation")}</h3>
        <ul style={{ margin: 0, paddingLeft: "1.2rem" }} className="text-soft">
          <li>{t("prepChargePhone")}</li>
          <li>{t("prepDownloadWifi")}</li>
          <li>{t("prepWater")}</li>
          <li>{t("prepShoes")}</li>
          <li>{t("prepRespect")}</li>
          <li>{t("prepRestrictions")}</li>
          <li>{t("prepKeepPhotos")}</li>
          <li>{t("prepTestOffline")}</li>
        </ul>
      </section>

      {landmarks && (
        <section className="section">
          <div className="section-head">
            <h2>{t("featuredLocations")}</h2>
            <Link to="/landmarks">{t("exploreAllLocations")} →</Link>
          </div>
          <div className="grid grid-3">
            {landmarks.slice(0, 6).map((landmark) => (
              <LandmarkCard key={landmark.slug} landmark={landmark} />
            ))}
          </div>
        </section>
      )}

      <div className="flex gap-1 mt-3 flex-wrap">
        <Link to="/trails" className="btn btn-primary btn-large">{t("exploreTrails")}</Link>
        <Link to="/downloads" className="btn btn-secondary btn-large">{t("downloadOffline")}</Link>
      </div>
    </div>
  );
}