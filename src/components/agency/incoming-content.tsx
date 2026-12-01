import { ClipboardList, SearchX } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Notice } from "@/components/admin/notice";
import { jakartaDayOf } from "@/components/customer/booking-query";
import { getSlotLabels } from "@/components/customer/slot-labels";
import { EmptyState } from "@/components/ui/empty-state";
import { ClientMessages } from "@/i18n/client-messages";
import { Link } from "@/i18n/navigation";
import { AgencyError, getMyAgency } from "@/lib/agency/agency";
import { getCatalogServices, getServiceAreas } from "@/lib/catalog/cached";
import { formatRupiah } from "@/lib/format";
import { jobProgress, JobsError, listAgencyCleaners, listAgencyJobs, type AgencyCleaner, type AgencyJob } from "@/lib/jobs/jobs";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { incomingCounts, incomingJobs, incomingOrder, incomingTabs, matchesSearch, parseIncomingStatus, parseSearch, type IncomingStatus } from "./agency-views";
import { CountTile, DetailArrow, FilterLinks, Initials, JobStatus, UrgentPill, SearchField } from "./agency-ui";
import { AssignCell } from "./assign-cell";
import { AssignNotice } from "./assign-notice";
import { AutoRefresh } from "@/components/ui/auto-refresh";
import { NoAgency } from "./no-agency";
import { isUrgent, orderCutoffAt } from "@/lib/jobs/order-cutoff";
import { panel } from "./styles";

type SearchParams = Record<string, string | string[] | undefined>;

const cell = "px-4 py-3 align-middle";
const headCell = "px-4 py-3 text-left text-xs font-semibold text-ink-muted";

type Read = { jobs: AgencyJob[]; cleaners: AgencyCleaner[] } | null;

// "Pekerjaan masuk" (D2, after the mock Partner-Jobs; T18, T28): the paid jobs HomeKlin routed to this
// agency that are not finished yet, with four counts above (waiting for a cleaner, assigned, under way,
// finished this week), tabs (?status=, 2026-12-01: Perlu petugas, which is the default, Ditugaskan,
// Berlangsung, Belum check-out, Tidak terlaksana, and Semua; every job is in one of the first five, each
// listed in its own order, agency-views.ts) and a search (?q=, also by order number, keeping the tab)
// that work as plain addresses, the agency's fee for each job ("perkiraan" until check-out
// records the real one, B4), and for every job nobody has checked in to yet the control that assigns
// one of the agency's own cleaners. Everything is read with the agency's own session: agency_jobs()
// and agency_cleaners() answer with this agency's rows only.
export async function IncomingContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [t, locale, params] = await Promise.all([getTranslations("AgencyOrdersPage"), getLocale(), searchParams]);
  const status = parseIncomingStatus(params.status);
  const query = parseSearch(params.q);

  let data: Read;
  try {
    const client = await createSupabaseServerClient({ writeCookies: false });
    if (!(await getMyAgency(client))) data = null;
    else {
      const [jobs, cleaners] = await Promise.all([listAgencyJobs(client), listAgencyCleaners(client)]);
      data = { jobs, cleaners };
    }
  } catch (error) {
    // Only a failed read becomes a message; anything else (such as Next.js' own signals) goes on.
    if (!(error instanceof JobsError || error instanceof AgencyError)) throw error;
    console.error(error);
    return (
      <Notice tone="danger" title={t("errorTitle")}>
        {t("errorBody")}
      </Notice>
    );
  }
  if (!data) return <NoAgency title={t("noAgencyTitle")} body={t("noAgencyBody")} />;

  const now = new Date();
  const counts = incomingCounts(data.jobs, now);
  const [services, areas, labels] = await Promise.all([getCatalogServices(), getServiceAreas(), getSlotLabels(locale)]);
  const serviceName = (id: string) => services.find((service) => service.id === id)?.name[locale];
  const areaName = (id: string) => areas.find((area) => area.id === id)?.name[locale] ?? id;
  const fee = (job: AgencyJob) =>
    job.agencyFeeFinal ? formatRupiah(job.agencyFeeIdr, locale) : t("feeEstimate", { fee: formatRupiah(job.agencyFeeIdr, locale) });

  const open = incomingJobs(data.jobs, status, now);
  const rows = open.filter((job) =>
    matchesSearch([serviceName(job.serviceId), areaName(job.areaId), job.address, job.cleanerName, job.orderCode], query),
  );
  const choices = data.cleaners.map((cleaner) => ({ id: cleaner.id, fullName: cleaner.fullName }));

  // Every address names its tab, and the search keeps it (and the tab keeps the search).
  const filterHref = (next: IncomingStatus) => ({
    pathname: "/agency/orders",
    query: { status: next, ...(query ? { q: query } : {}) },
  });
  const filters = incomingTabs.map((key) => ({
    key,
    label: t(`filter.${key}`),
    // The first five tabs carry their count; "Semua" is their sum without the missed.
    count: key === "all" ? undefined : counts[key],
    href: filterHref(key),
    current: key === status,
  }));
  // The order the tab lists its jobs in, said in the line under the filters.
  const countKey = { newestOrder: "countNewest", earliestStart: "count", latestStart: "countLatest" } as const;

  return (
    <ClientMessages namespaces={["AgencyOrdersPage"]}>
      {/* A new order shows up without a reload (2026-12-01); it waits while the agency is typing or choosing. */}
      <AutoRefresh />
      <ul aria-label={t("countsLabel")} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {/* Each tile filters the list below, as its tab does (UX audit item 14). */}
        <CountTile value={counts.unassigned} label={t("counts.unassigned")} href={filterHref("unassigned")} current={status === "unassigned"} />
        <CountTile value={counts.assigned} label={t("counts.assigned")} href={filterHref("assigned")} current={status === "assigned"} />
        <CountTile value={counts.inProgress} label={t("counts.inProgress")} href={filterHref("inProgress")} current={status === "inProgress"} />
        <CountTile value={counts.completedThisWeek} label={t("counts.completedThisWeek")} dark />
      </ul>

      <section aria-labelledby="incoming-title" className={`${panel} flex min-w-0 flex-col overflow-hidden`}>
        <h2 id="incoming-title" className="sr-only">
          {t("listTitle")}
        </h2>
        <div className="flex flex-col items-start gap-4 px-5 pt-5 pb-4">
          <FilterLinks label={t("filterLabel")} options={filters} />
          <SearchField
            id="incoming-search"
            label={t("searchLabel")}
            placeholder={t("searchPlaceholder")}
            submit={t("searchSubmit")}
            value={query}
            keep={{ status }}
          />
        </div>
        <p className="px-5 pb-3 text-sm text-ink-muted" aria-live="polite">
          {query ? t("countSearch", { count: rows.length, query }) : t(countKey[incomingOrder(status)], { count: rows.length })}
        </p>
        {status === "missed" || status === "overdue" ? <p className="px-5 pb-3 text-sm text-ink-muted">{t(status === "missed" ? "missedNote" : "overdueNote")}</p> : null}
        <AssignNotice key={status}>
          {rows.length === 0 ? (
            <div className="px-5 pb-5">
              {query ? (
                <EmptyState tone="forest" icon={SearchX} title={t("searchEmptyTitle")}>
                  {t("searchEmptyBody")}
                </EmptyState>
              ) : (
                <EmptyState tone="forest" icon={ClipboardList} title={t(status === "all" ? "emptyTitle" : "filterEmptyTitle")}>
                  {t(status === "all" ? "emptyBody" : "filterEmptyBody")}
                </EmptyState>
              )}
            </div>
          ) : (
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">{t("caption")}</caption>
              <thead className="hidden bg-sunken md:table-header-group">
                <tr>
                  <th scope="col" className={headCell}>
                    {t("table.order")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("table.when")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("table.status")}
                  </th>
                  <th scope="col" className={`${headCell} hidden lg:table-cell`}>
                    {t("table.cleaner")}
                  </th>
                  <th scope="col" className={`${headCell} hidden text-right md:table-cell`}>
                    {t("table.fee")}
                  </th>
                  <th scope="col" className={headCell}>
                    <span className="sr-only">{t("table.detail")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((job) => {
                  const progress = jobProgress(job, now);
                  const urgent = isUrgent(job, now) ? <UrgentPill label={t("urgent", { time: labels.time(orderCutoffAt(job.startsAt)) })} /> : null;
                  const service = serviceName(job.serviceId) ?? t("serviceFallback");
                  const detail = { pathname: "/agency/orders/job", query: { order: job.id, ...(status === "all" ? { tab: "all" } : {}), ...(query ? { q: query } : {}) } };
                  const where = `${job.orderCode}, ${areaName(job.areaId)}`;
                  const day = labels.day({ date: jakartaDayOf(job.startsAt, now).date, relative: jakartaDayOf(job.startsAt, now).relative });
                  const cleaner = (
                    <CleanerCell
                      job={job}
                      choices={choices}
                      // Nobody can be put on a job that is over (the database refuses it too: job_ended).
                      canAssign={!job.checkedInAt && progress !== "missed"}
                      none={t("noCleaner")}
                    />
                  );
                  return (
                    <tr key={job.id} data-job={job.id} className="border-t border-border align-top transition-colors duration-150 ease-out-quart hover:bg-field">
                      <td className={cell}>
                        <Link href={detail} className="font-semibold text-ink underline decoration-border-control underline-offset-4 transition-colors duration-150 ease-out-quart hover:decoration-primary active:text-band">
                          {service}
                        </Link>
                        <span className="mt-0.5 block text-xs text-ink-muted">{where}</span>
                        <span className="mt-0.5 block text-xs text-ink-muted">{job.address}</span>
                        {/* Phones and tablets: the rest of the job under its name, so nothing scrolls sideways. */}
                        <span className="mt-3 flex flex-col items-start gap-2 md:hidden">
                          <span className="text-ink tabular-nums">{t("whenValue", { day, window: labels.window(job) })}</span>
                          <JobStatus progress={progress} label={t(`status.${progress}`)} />
                          {urgent}
                          {cleaner}
                          <span className="text-ink tabular-nums">{t("feeValue", { fee: fee(job) })}</span>
                        </span>
                      </td>
                      <td className={`${cell} hidden whitespace-nowrap text-ink tabular-nums md:table-cell`}>
                        <span className="block">{day}</span>
                        <span className="block text-xs text-ink-muted">{t("windowValue", { window: labels.window(job) })}</span>
                      </td>
                      <td className={`${cell} hidden md:table-cell`}>
                        <span className="flex flex-col items-start gap-2">
                          <JobStatus progress={progress} label={t(`status.${progress}`)} />
                          {urgent}
                          <span className="lg:hidden">{cleaner}</span>
                        </span>
                      </td>
                      <td className={`${cell} hidden min-w-64 lg:table-cell`}>{cleaner}</td>
                      <td className={`${cell} hidden text-right whitespace-nowrap text-ink tabular-nums md:table-cell`}>
                        {formatRupiah(job.agencyFeeIdr, locale)}
                        {job.agencyFeeFinal ? null : <span className="block text-xs text-ink-muted">{t("estimate")}</span>}
                      </td>
                      <td className={`${cell} w-14 text-right`}>
                        <DetailArrow href={detail} label={t("detailFor", { service, day })} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </AssignNotice>
      </section>
    </ClientMessages>
  );
}

// Not started: the assign control, or the cleaner with "Ganti" (AssignCell). Under way, or over without a
// check-in: the cleaner only (or "Belum ada petugas"), as nobody can be put on it any more.
function CleanerCell({ job, choices, canAssign, none }: { job: AgencyJob; choices: { id: string; fullName: string }[]; canAssign: boolean; none: string }) {
  if (canAssign) return <AssignCell orderId={job.id} orderCode={job.orderCode} cleaners={choices} cleanerId={job.cleanerId} cleanerName={job.cleanerName} />;
  if (!job.cleanerName) return job.completedAt || job.checkedInAt ? null : <span className="text-ink-muted">{none}</span>;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Initials name={job.cleanerName} />
      <span className="min-w-0 text-ink">{job.cleanerName}</span>
    </span>
  );
}
