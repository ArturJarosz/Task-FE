import {differenceInCalendarDays, parseISO} from "date-fns";
import {ContractStatus} from "../../generated/models/contract-status";
import {ProjectHealth} from "../../generated/models/project-health";
import {ProjectHealthArea} from "../../generated/models/project-health-area";
import {ProjectHealthCheck} from "../../generated/models/project-health-check";
import {ProjectHealthCheckType} from "../../generated/models/project-health-check-type";
import {ProjectHealthItem} from "../../generated/models/project-health-item";
import {ProjectHealthItemType} from "../../generated/models/project-health-item-type";
import {ProjectHealthLevel} from "../../generated/models/project-health-level";
import {ProjectHealthResult} from "../../generated/models/project-health-result";
import {formatPln} from "../../shared/utils/money-utils";
import {formatDay, relativeDayLabel} from "../../shared/utils/date-utils";
import {plural} from "../../shared/utils/label-utils";
import {severityTextClass, statusSeverity} from "../../shared/status-severity";
import {DEPOSIT_NAME} from "../../finance/installment/installment-utils";

// The backend sends codes, dates and amounts; every text and link of project health is made here, so the list popover
// and the card on the project page always say the same

export interface HealthLevelText {
    label: string;
    icon: string;
}

export interface HealthResultText {
    label: string;
    icon: string;
    colorClass: string;
}

export interface HealthAreaText {
    area: ProjectHealthArea;
    label: string;
    icon: string;
}

export interface HealthCheckText {
    title: string;
    // What is behind the issue: items, dates and amounts
    detail: string;
}

// Where an issue can be fixed; the contract is edited in a dialog of the project page, so its link has no route
export interface HealthCheckLink {
    label: string;
    route: (string | number)[] | null;
    queryParams?: Record<string, string>;
}

// Worst first. A level only says what the checks found: they also cover payments, so it must not sound like a forecast
// of whether the project ends on time
export const HEALTH_LEVELS: Record<ProjectHealthLevel, HealthLevelText> = {
    [ProjectHealthLevel.PROBLEMS]: {label: 'Problems', icon: 'pi pi-exclamation-circle'},
    [ProjectHealthLevel.WARNINGS]: {label: 'Warnings', icon: 'pi pi-exclamation-triangle'},
    [ProjectHealthLevel.NO_ISSUES]: {label: 'No issues', icon: 'pi pi-check-circle'},
    [ProjectHealthLevel.NOT_CHECKED]: {label: 'Not checked', icon: 'pi pi-minus'},
};

export const HEALTH_LEVEL_OPTIONS = (Object.keys(HEALTH_LEVELS) as ProjectHealthLevel[])
    .map(id => ({id, label: HEALTH_LEVELS[id].label}));

// A check's icon is the one of the level it gives, in the text colour of its tag severity (status-severity.ts)
const result = (label: string, checkResult: ProjectHealthResult, level: ProjectHealthLevel): HealthResultText =>
    ({label, icon: HEALTH_LEVELS[level].icon, colorClass: severityTextClass(statusSeverity(checkResult))});

export const HEALTH_RESULTS: Record<ProjectHealthResult, HealthResultText> = {
    [ProjectHealthResult.FAILED]: result('Problem', ProjectHealthResult.FAILED, ProjectHealthLevel.PROBLEMS),
    [ProjectHealthResult.WARNING]: result('Warning', ProjectHealthResult.WARNING, ProjectHealthLevel.WARNINGS),
    [ProjectHealthResult.PASSED]: result('Passed', ProjectHealthResult.PASSED, ProjectHealthLevel.NO_ISSUES),
};

export const HEALTH_AREAS: HealthAreaText[] = [
    {area: ProjectHealthArea.CONTRACT, label: 'Contract', icon: 'pi pi-file'},
    {area: ProjectHealthArea.STAGES, label: 'Stages', icon: 'pi pi-flag'},
    {area: ProjectHealthArea.PAYMENTS, label: 'Payments', icon: 'pi pi-wallet'},
    {area: ProjectHealthArea.ACTIVITY, label: 'Activity', icon: 'pi pi-clock'},
];

const LEVEL_ORDER = Object.keys(HEALTH_LEVELS);
const RESULT_ORDER = Object.keys(HEALTH_RESULTS);
// More than any project has checks, so the issues only order projects of one level
const ISSUES_STEP = 100;
// An issue names this many items and counts the rest
const MAX_ITEMS = 3;
const KNOWN_CHECK_TYPES = new Set<string>(Object.values(ProjectHealthCheckType));

// A backend newer or older than this page can send a level, check or result it doesn't know. Those are left out (an
// unknown level counts as not checked), so one unknown value never breaks a page that shows health
export function healthLevel(health: ProjectHealth | null | undefined): ProjectHealthLevel {
    const level = health?.level;
    return level && level in HEALTH_LEVELS ? level : ProjectHealthLevel.NOT_CHECKED;
}

export function knownChecks(health: ProjectHealth | null | undefined): ProjectHealthCheck[] {
    return (health?.checks ?? []).filter(check => !!check.result && check.result in HEALTH_RESULTS
        && KNOWN_CHECK_TYPES.has(check.type!));
}

// The checks that failed or warned, failed ones first
export function healthIssues(health: ProjectHealth | null | undefined): ProjectHealthCheck[] {
    return worstFirst(knownChecks(health).filter(check => check.result !== ProjectHealthResult.PASSED));
}

// Keeps the backend's order within one result
export function worstFirst(checks: ProjectHealthCheck[]): ProjectHealthCheck[] {
    return [...checks].sort((a, b) => RESULT_ORDER.indexOf(a.result!) - RESULT_ORDER.indexOf(b.result!));
}

// "1 problem, 2 warnings", or the level's name when there is neither
export function healthLabel(health: ProjectHealth): string {
    const issues = healthIssues(health);
    const problems = issues.filter(check => check.result === ProjectHealthResult.FAILED).length;
    const warnings = issues.length - problems;
    return [problems ? plural(problems, 'problem') : '', warnings ? plural(warnings, 'warning') : '']
        .filter(Boolean).join(', ') || HEALTH_LEVELS[healthLevel(health)].label;
}

// Ascending is worst first: by level, then the most issues. Null for a project that isn't checked, as missing values
// sort last both ways
export function healthSortValue(health: ProjectHealth | undefined): number | null {
    const level = healthLevel(health);
    if (level === ProjectHealthLevel.NOT_CHECKED) {
        return null;
    }
    return LEVEL_ORDER.indexOf(level) * ISSUES_STEP - healthIssues(health).length;
}

// A passed check is one line; the switch below writes the issues
const PASSED_TITLES: Record<ProjectHealthCheckType, string> = {
    [ProjectHealthCheckType.CONTRACT_SIGNED]: 'Contract status in order',
    [ProjectHealthCheckType.CONTRACT_DEADLINE]: "Contract deadline isn't close",
    [ProjectHealthCheckType.STAGE_DEADLINES]: 'No stage deadlines close or passed',
    [ProjectHealthCheckType.STAGE_DEADLINES_SET]: 'Every open stage has a deadline',
    [ProjectHealthCheckType.STAGES_WITHIN_CONTRACT]: 'No stages end after the contract deadline',
    [ProjectHealthCheckType.INSTALLMENTS_ON_TIME]: 'No overdue installments',
    [ProjectHealthCheckType.INSTALLMENT_DUE_DATES_SET]: 'Unpaid installments have a due date',
    [ProjectHealthCheckType.STAGE_INSTALLMENTS_SET]: 'Every stage has an installment',
    [ProjectHealthCheckType.INSTALLMENTS_MATCH_CONTRACT]: 'Installments add up to the contract value',
    [ProjectHealthCheckType.FINISHED_STAGES_PAID]: 'Finished stages are paid',
    [ProjectHealthCheckType.RECENT_WORK]: 'No long break in work',
};

export function healthCheckText(check: ProjectHealthCheck, today: Date): HealthCheckText {
    if (check.result === ProjectHealthResult.PASSED) {
        return {title: PASSED_TITLES[check.type!] ?? '', detail: ''};
    }
    const items = check.items ?? [];
    const item = items[0];
    switch (check.type) {
        case ProjectHealthCheckType.CONTRACT_SIGNED:
            return contractStatusText(item);
        case ProjectHealthCheckType.CONTRACT_DEADLINE:
            return {
                title: check.result === ProjectHealthResult.FAILED ? 'Contract deadline passed' : 'Contract deadline is close',
                detail: `${formatDay(item?.date)}, ${relativeDay(item?.date, today)}`
            };
        case ProjectHealthCheckType.STAGE_DEADLINES: {
            const late = items.filter(stage => stage.result === ProjectHealthResult.FAILED).length;
            return {
                title: late ? `${plural(late, 'stage')} past ${late === 1 ? 'its' : 'their'} deadline`
                    : `${plural(items.length, 'stage')} due soon`,
                detail: list(items, stage => `${stage.name} (${relativeDay(stage.date, today)})`)
            };
        }
        case ProjectHealthCheckType.STAGE_DEADLINES_SET:
            return items.length
                ? {title: `${plural(items.length, 'stage')} without a deadline`, detail: list(items, stage => stage.name ?? '')}
                : {title: 'No stages yet', detail: 'Work is in progress'};
        case ProjectHealthCheckType.STAGES_WITHIN_CONTRACT:
            return {
                title: `${plural(items.length, 'stage')} ${items.length === 1 ? 'ends' : 'end'} after the contract deadline`,
                detail: list(items, stage => `${stage.name} (${formatDay(stage.date)})`)
            };
        case ProjectHealthCheckType.INSTALLMENTS_ON_TIME:
            return {
                title: `${plural(items.length, 'installment')} overdue`,
                detail: list(items, installment =>
                    `${paymentName(installment)} (${formatPln(installment.amount)}, due ${formatDay(installment.date)})`)
            };
        case ProjectHealthCheckType.INSTALLMENT_DUE_DATES_SET:
            return {
                title: `${plural(items.length, 'installment')} without a due date`,
                detail: list(items, paymentName)
            };
        case ProjectHealthCheckType.STAGE_INSTALLMENTS_SET:
            return {
                title: `${plural(items.length, 'stage')} without an installment`,
                detail: list(items, stage => stage.name ?? '')
            };
        case ProjectHealthCheckType.INSTALLMENTS_MATCH_CONTRACT:
            // With the deposit; the backend sends the total as one item
            return {
                title: "Installments don't add up to the contract value",
                detail: `${formatPln(item?.amount)} instead of ${formatPln(item?.expectedAmount)}`
            };
        case ProjectHealthCheckType.FINISHED_STAGES_PAID:
            return {
                title: `${plural(items.length, 'finished stage')} not paid`,
                detail: list(items, installment => `${paymentName(installment)} (${formatPln(installment.amount)})`)
            };
        case ProjectHealthCheckType.RECENT_WORK:
            return recentWorkText(item, today);
        default:
            return {title: '', detail: ''};
    }
}

// One check as the card and the list popover show it; the link to fix an issue only where a project is given (the card)
export interface HealthCheckRow {
    type: ProjectHealthCheckType;
    result: HealthResultText;
    text: HealthCheckText;
    link: HealthCheckLink | null;
}

export function healthCheckRow(check: ProjectHealthCheck, today: Date, projectId?: number): HealthCheckRow {
    return {
        type: check.type!,
        result: HEALTH_RESULTS[check.result!],
        text: healthCheckText(check, today),
        link: projectId !== undefined && check.result !== ProjectHealthResult.PASSED ? healthCheckLink(check, projectId) : null
    };
}

export function healthCheckLink(check: ProjectHealthCheck, projectId: number): HealthCheckLink {
    const items = check.items ?? [];
    switch (check.type) {
        case ProjectHealthCheckType.CONTRACT_SIGNED:
        case ProjectHealthCheckType.CONTRACT_DEADLINE:
            return {label: 'Edit contract', route: null};
        case ProjectHealthCheckType.STAGE_DEADLINES:
        case ProjectHealthCheckType.STAGE_DEADLINES_SET:
            return items.length === 1
                ? {label: 'Open stage', route: ['/projects', projectId, 'stages', items[0].itemId!]}
                : {label: 'Stages', route: ['/projects', projectId, 'stages']};
        case ProjectHealthCheckType.STAGES_WITHIN_CONTRACT:
            return {label: 'Timeline', route: ['/projects', projectId, 'timeline']};
        case ProjectHealthCheckType.INSTALLMENTS_ON_TIME:
        case ProjectHealthCheckType.INSTALLMENT_DUE_DATES_SET:
        case ProjectHealthCheckType.STAGE_INSTALLMENTS_SET:
        case ProjectHealthCheckType.INSTALLMENTS_MATCH_CONTRACT:
        case ProjectHealthCheckType.FINISHED_STAGES_PAID:
            return {label: 'Installments', route: ['/projects', projectId, 'finance'], queryParams: {tab: 'installments'}};
        default:
            // Time is logged on the tasks of the stages
            return {label: 'Stages', route: ['/projects', projectId, 'stages']};
    }
}

function contractStatusText(item: ProjectHealthItem | undefined): HealthCheckText {
    switch (item?.contractStatus) {
        case ContractStatus.OFFER:
            return {title: "Contract isn't signed", detail: 'Work is in progress on an offer'};
        case ContractStatus.ACCEPTED:
            return {title: "Contract isn't signed", detail: 'Work is in progress on an accepted offer'};
        case ContractStatus.REJECTED:
            return {title: 'Contract rejected', detail: 'The project is still open'};
        default:
            return {title: 'Contract terminated', detail: 'The project is still open'};
    }
}

function recentWorkText(item: ProjectHealthItem | undefined, today: Date): HealthCheckText {
    if (item?.itemType === ProjectHealthItemType.PROJECT_START) {
        return {title: 'No work logged yet', detail: `The project started on ${formatDay(item.date)}`};
    }
    const days = item?.date ? differenceInCalendarDays(today, parseISO(item.date)) : 0;
    return {title: `No work logged for ${plural(days, 'day')}`, detail: `Last on ${formatDay(item?.date)}`};
}

// The backend names an installment by its stage; the deposit is the one without a stage, so it has no name
function paymentName(installment: ProjectHealthItem): string {
    return installment.name ?? DEPOSIT_NAME;
}

// The first items by name, with the rest counted: "Concept, Interior, Site visit and 2 more"
function list(items: ProjectHealthItem[], text: (item: ProjectHealthItem) => string): string {
    const named = items.slice(0, MAX_ITEMS).map(text).join(', ');
    return items.length > MAX_ITEMS ? `${named} and ${items.length - MAX_ITEMS} more` : named;
}

function relativeDay(date: string | undefined, today: Date): string {
    return date ? relativeDayLabel(parseISO(date), today) : '';
}

