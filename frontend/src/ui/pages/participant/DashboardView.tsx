import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowRight, CalendarClock, CalendarDays, Check, Clock3, X } from 'lucide-react';
import { isCancelledRegistrationStatus, REGISTRATION_STATUS_LABELS, type EventDto, type RegistrationStatus } from '@/core/entities';
import { formatSofiaDate } from '@/lib/datetime';
import { StatusTrack } from '@/ui/pages/participant/StatusTrack';
import { formatRegistrationDeadline, getRegistrationGroup, type RegistrationGroup } from './dashboard-data';
import './dashboard.css';

/** Shared by the live dashboard and the development preview. */
export interface DashboardRegItem {
  eventId: string;
  eventSlug: string;
  eventName: string;
  eventStartsAt: string | null;
  eventEndsAt: string | null;
  code: string;
  status: RegistrationStatus;
  attended: boolean;
  categoryLabel: string | null;
  roleLabel: string;
}

export interface DashboardViewProps {
  now: number;
  registrations: DashboardRegItem[];
  openEvents: Pick<EventDto, 'id' | 'name' | 'slug' | 'status' | 'registrationClosesAt'>[];
}

type RegistrationFilter = RegistrationGroup | 'all';

export function DashboardView({ now, registrations, openEvents }: DashboardViewProps) {
  const [filter, setFilter] = useState<RegistrationFilter>('current');
  const groups = registrations.map(reg => ({ reg, group: getRegistrationGroup(reg, now) }));
  const visibleRegistrations = groups.filter(item => filter === 'all' || item.group === filter);
  const filters: { value: RegistrationFilter; label: string; count: number }[] = [
    { value: 'current', label: 'Настоящи', count: groups.filter(item => item.group === 'current').length },
    { value: 'past', label: 'Минали', count: groups.filter(item => item.group === 'past').length },
    { value: 'cancelled', label: 'Отказани от организацията', count: groups.filter(item => item.group === 'cancelled').length },
    { value: 'all', label: 'Всички', count: registrations.length },
  ];
  const emptyTitles: Record<RegistrationFilter, string> = {
    current: 'Нямате настоящи регистрации',
    past: 'Все още нямате минали участия',
    cancelled: 'Нямате отказани регистрации',
    all: 'Все още нямате регистрации',
  };

  return (
    <div className='participant-dashboard'>
      <header className='dashboard-heading'>
        <h1>Моето табло</h1>
      </header>

      <div className='dashboard-columns'>
        <section className='dashboard-panel dashboard-registrations' aria-labelledby='dashboard-registrations-title'>
          <div className='dashboard-section-heading'>
            <div><p className='dashboard-eyebrow'>ВАШЕТО УЧАСТИЕ</p><h2 id='dashboard-registrations-title'>Моите регистрации</h2></div>
          </div>
          <div className='dashboard-filters' role='group' aria-label='Филтрирай регистрациите'>
            {filters.map(item => (
              <button
                key={item.value}
                type='button'
                className={item.value === 'cancelled' ? 'dashboard-filter-cancelled' : undefined}
                aria-pressed={filter === item.value}
                onClick={() => setFilter(item.value)}>
                <span className='dashboard-filter-label'>{item.label}</span>
                <span className='dashboard-filter-count'>{item.count}</span>
              </button>
            ))}
          </div>
          <div className='dashboard-registration-list' aria-live='polite'>
            {visibleRegistrations.length > 0 ? visibleRegistrations.map(({ reg, group }) => (
              <RegistrationCard key={reg.eventId} reg={reg} past={group === 'past'} />
            )) : (
              <div className='dashboard-empty'>
                <span className='dashboard-empty-icon' aria-hidden='true'>—</span>
                <h3>{emptyTitles[filter]}</h3>
                <p>{filter === 'current' || registrations.length === 0 ? 'Разгледайте отворените събития и изберете следващото си предизвикателство.' : 'Тук ще се появят регистрациите от тази група.'}</p>
                {filter !== 'current' && registrations.length > 0 && (
                  <button type='button' className='dashboard-text-action' onClick={() => setFilter('all')}>Покажи всички <ArrowRight aria-hidden='true' size={16} /></button>
                )}
              </div>
            )}
          </div>
        </section>

        <aside id='dashboard-open-events' className='dashboard-panel dashboard-discover' aria-labelledby='dashboard-events-title' tabIndex={-1}>
          <div className='dashboard-section-heading'>
            <div><p className='dashboard-eyebrow'>ЗАПИШЕТЕ СЕ СЕГА</p><h2 id='dashboard-events-title'>Отворени събития</h2></div>
          </div>
          {openEvents.length === 0 ? (
            <div className='dashboard-no-events'>
              <CalendarDays aria-hidden='true' size={22} />
              <h3>Новите събития предстоят.</h3>
              <p>В момента няма отворени събития за записване. Очакваме ви отново тук!</p>
            </div>
          ) : (
            <div className='dashboard-event-list'>
              {openEvents.map((event) => (
                <Link key={event.id} to='/register/$eventId' params={{ eventId: event.id }} className='dashboard-event' data-tone='green'>
                  <span className='dashboard-event-top'><span><i />Отворено за записване</span></span>
                  <span className='dashboard-event-deadline'>
                    <Clock3 aria-hidden='true' size={13} />
                    {event.registrationClosesAt && Number.isFinite(Date.parse(event.registrationClosesAt)) ? (
                      <time dateTime={event.registrationClosesAt} title='Краен срок за записване, българско време'>{formatRegistrationDeadline(event.registrationClosesAt)}</time>
                    ) : <span>{formatRegistrationDeadline(null)}</span>}
                  </span>
                  <h3>{event.name}</h3>
                  <span className='dashboard-event-action'>Запиши се <ArrowRight aria-hidden='true' size={17} /></span>
                </Link>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function RegistrationCard({ reg, past }: { reg: DashboardRegItem; past: boolean }) {
  const cancelled = isCancelledRegistrationStatus(reg.status);
  const statusLabel = cancelled ? REGISTRATION_STATUS_LABELS[reg.status] : reg.attended ? 'Присъствал/а' : past ? 'Приключило събитие' : reg.status === 'confirmed' ? 'Потвърдена' : 'В изчакване';
  const StatusIcon = cancelled ? X : reg.attended || reg.status === 'confirmed' ? Check : Clock3;
  const startsAt = reg.eventStartsAt && Number.isFinite(Date.parse(reg.eventStartsAt)) ? reg.eventStartsAt : null;
  const endsAt = reg.eventEndsAt && Number.isFinite(Date.parse(reg.eventEndsAt)) ? reg.eventEndsAt : null;

  return (
    <article className='dashboard-registration' data-status={reg.status} data-past={past}>
      <div className='dashboard-registration-top'>
        <span className='dashboard-registration-reference' title={`Референтен номер: ${reg.code}`} data-ph-mask>
          <span data-ph-unmask>ID</span>{reg.code}
        </span>
        <span className='dashboard-status'><StatusIcon aria-hidden='true' size={13} />{statusLabel}</span>
      </div>
      <h3>{reg.eventName}</h3>
      <p className='dashboard-registration-meta'>{[reg.categoryLabel, reg.roleLabel].filter(Boolean).join(' · ')}</p>
      <p className='dashboard-registration-date'>
        <CalendarDays aria-hidden='true' size={14} />
        <span><span className='dashboard-date-label'>Дата на събитието:</span>{' '}
          {startsAt ? <><time dateTime={startsAt}>{formatSofiaDate(startsAt)}</time>{endsAt && formatSofiaDate(startsAt) !== formatSofiaDate(endsAt) && <> – <time dateTime={endsAt}>{formatSofiaDate(endsAt)}</time></>}</>
            : endsAt ? <>До <time dateTime={endsAt}>{formatSofiaDate(endsAt)}</time></> : 'Предстои да бъде обявена'}
        </span>
      </p>
      {!cancelled && !past && <div className='dashboard-registration-progress'><StatusTrack status={reg.status} attended={reg.attended} /></div>}
      <div className='dashboard-registration-footer'>
        {!cancelled && !past && (
          <Link className='dashboard-schedule-link' to='/me/$eventSlug/schedule' params={{ eventSlug: reg.eventSlug }} aria-label={`Програма на ${reg.eventName}`}>
            <CalendarClock aria-hidden='true' size={16} /> Програма
          </Link>
        )}
        <Link className='dashboard-detail-link' to='/me/$eventSlug' params={{ eventSlug: reg.eventSlug }} aria-label={`Виж детайли за ${reg.eventName}`}>
          Виж детайли <ArrowRight aria-hidden='true' size={16} />
        </Link>
      </div>
    </article>
  );
}
