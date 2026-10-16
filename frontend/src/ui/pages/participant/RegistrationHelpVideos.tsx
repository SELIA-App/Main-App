import { ChevronDown, CirclePlay, CircleHelp, ExternalLink } from "lucide-react";

const HELP_VIDEOS = [
  { title: "Регистрация в платформата", url: "https://www.youtube.com/watch?v=VIDEO_ID_1" },
  { title: "Регистрация на ученици", url: "https://www.youtube.com/watch?v=VIDEO_ID_2" },
  { title: "Регистрация на учители", url: "https://www.youtube.com/watch?v=VIDEO_ID_3" },
] as const;

/** Collapsed list of YouTube walkthroughs shown under the sign-in box. */
export function RegistrationHelpVideos() {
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
        {HELP_VIDEOS.map(({ title, url }) => (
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
