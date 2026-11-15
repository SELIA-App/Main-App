import { ChevronDown, CirclePlay, CircleHelp, ExternalLink } from "lucide-react";
import { env } from "@/config/env";

/**
 * Collapsed list of video walkthroughs shown under the sign-in box. The videos
 * are configured per deployment (`VITE_HELP_VIDEOS`); with none, nothing shows.
 */
export function RegistrationHelpVideos() {
  if (env.helpVideos.length === 0) return null;
  return (
    <details className="dashboard-help-videos">
      <summary>
        <CircleHelp className="dashboard-help-videos-icon" aria-hidden="true" />
        <span className="flex-1">
          <span className="dashboard-help-videos-title">Нужда от помощ с регистрацията?</span>
          <span className="dashboard-help-videos-hint">Кратки видео инструкции стъпка по стъпка.</span>
        </span>
        <ChevronDown className="dashboard-help-videos-chevron" aria-hidden="true" />
      </summary>
      <ul>
        {env.helpVideos.map(({ title, url }) => (
          <li key={url}>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <span className="dashboard-help-videos-play">
                <CirclePlay aria-hidden="true" />
              </span>
              <span className="flex-1">{title}</span>
              <ExternalLink className="dashboard-help-videos-external" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
