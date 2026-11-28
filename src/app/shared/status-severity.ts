// One place that decides the color of every status tag in the app.
// Keys are the backend status enums from src/app/generated/models; values are p-tag severities.

import {CalendarEventSyncStatus} from '../generated/models/calendar-event-sync-status';
import {CalendarShareRole} from '../generated/models/calendar-share-role';
import {ContractStatus} from '../generated/models/contract-status';
import {GoogleCalendarConnectionStatus} from '../generated/models/google-calendar-connection-status';
import {ProjectHealthLevel} from '../generated/models/project-health-level';
import {ProjectHealthResult} from '../generated/models/project-health-result';
import {ProjectStatus} from '../generated/models/project-status';
import {ReleaseNoteType} from '../generated/models/release-note-type';
import {StageStatus} from '../generated/models/stage-status';
import {TaskStatus} from '../generated/models/task-status';

export type TagSeverity = 'secondary' | 'info' | 'warn' | 'success' | 'danger' | 'contrast';

export type Status = ProjectStatus | StageStatus | TaskStatus | ContractStatus | CalendarEventSyncStatus
    | GoogleCalendarConnectionStatus | CalendarShareRole | ReleaseNoteType | ProjectHealthLevel | ProjectHealthResult;

// Several enums share values (TO_DO, DONE, REJECTED, COMPLETED...), so the map is keyed by the string value.
// Adding a value to any of the enums above makes this a compile error until it gets a severity.
const SEVERITY: Record<`${Status}`, TagSeverity> = {
    // Project, stage and task
    TO_DO: 'info',
    IN_PROGRESS: 'warn',
    DONE: 'success',
    COMPLETED: 'success',
    REJECTED: 'danger',
    // Contract
    OFFER: 'secondary',
    ACCEPTED: 'info',
    SIGNED: 'info',
    TERMINATED: 'danger',
    // Calendar event sync
    PENDING: 'warn',
    SYNCED: 'success',
    DELETE_PENDING: 'warn',
    // Google Calendar connection
    DISABLED: 'secondary',
    NOT_CONFIGURED: 'secondary',
    CONNECTED: 'success',
    INVALID_CREDENTIALS: 'danger',
    PERMISSION_DENIED: 'danger',
    CALENDAR_NOT_FOUND: 'danger',
    CONNECTION_FAILED: 'danger',
    // Google Calendar share role
    READER: 'info',
    WRITER: 'success',
    FREE_BUSY_READER: 'secondary',
    OWNER: 'warn',
    // Release note type
    NEW: 'info',
    IMPROVED: 'success',
    FIXED: 'warn',
    // Project health
    PROBLEMS: 'danger',
    WARNINGS: 'warn',
    NO_ISSUES: 'success',
    NOT_CHECKED: 'secondary',
    // Project health check
    FAILED: 'danger',
    WARNING: 'warn',
    PASSED: 'success',
};

export function statusSeverity(status: Status | string | null | undefined): TagSeverity {
    return (status && SEVERITY[status as `${Status}`]) || 'secondary';
}

// Usage in a template (label comes from the configuration entries via resolveLabel()):
//   <p-tag [value]="resolveLabel(project.status, statuses)" [severity]="statusSeverity(project.status)" />
// Expose it in the component:  protected readonly statusSeverity = statusSeverity;

// Text colour of a severity, for an icon or a line that goes with a tag of that severity (the icon of a health check):
// the shade the tag's own text uses, which keeps 4.5:1 on white
const SEVERITY_TEXT: Record<TagSeverity, string> = {
    secondary: 'text-gray-500',
    info: 'text-brand-600',
    warn: 'text-warning-700',
    success: 'text-success-700',
    danger: 'text-error-700',
    contrast: 'text-gray-800',
};

export function severityTextClass(severity: TagSeverity): string {
    return SEVERITY_TEXT[severity];
}

// Paid state of a finance item (cost, supply, contractor job, installment): a tag next to its name, like a status.
// It isn't a backend enum, so it has its own helper: green once paid, grey until then
export function paidSeverity(paid: boolean | null | undefined): TagSeverity {
    return paid ? 'success' : 'secondary';
}
