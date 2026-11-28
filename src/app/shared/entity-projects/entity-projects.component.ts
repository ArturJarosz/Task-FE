import {ChangeDetectionStrategy, Component, Input} from "@angular/core";
import {CurrencyPipe, DatePipe} from "@angular/common";
import {RouterLink} from "@angular/router";
import {TableLazyLoadEvent, TableModule} from "primeng/table";
import {TagModule} from "primeng/tag";
import {EntityProjectsSummary} from "../../generated/models/entity-projects-summary";
import {ConfigurationEntry} from "../../generated/models/configuration-entry";
import {resolveLabel} from "../utils/label-utils";
import {statusSeverity} from "../status-severity";
import {EmptyStateComponent} from "../empty-state/empty-state.component";
import {NotSetComponent} from "../not-set/not-set.component";
import {fieldValue, SortValue, TableSort, toTableSort} from "../../shared/utils/sort-utils";
import {SortRowsPipe} from "../../shared/sort-rows/sort-rows.pipe";
import {phoneLayout} from "../utils/breakpoint";
import {healthSortValue} from "../../project-health/model/project-health-texts";
import {ProjectHealthBadgeComponent} from "../../project-health/project-health-badge/project-health-badge.component";
import {ProjectHealthTagComponent} from "../../project-health/project-health-tag/project-health-tag.component";
import {ThreeStepSortDirective} from "../sort-rows/three-step-sort.directive";

// "Projects" section card on person detail pages (architect, client): the projects from an EntityProjectsSummary.
@Component({
    selector: 'app-entity-projects',
    templateUrl: 'entity-projects.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: true,
    imports: [ProjectHealthBadgeComponent, ProjectHealthTagComponent, ThreeStepSortDirective, SortRowsPipe, TableModule, TagModule, RouterLink, CurrencyPipe, DatePipe, EmptyStateComponent, NotSetComponent]
})
export class EntityProjectsComponent {

    // Column sort of the table: it is lazy, so it only reports the sort and the sortRows pipe sorts a copy of the rows
    sort: TableSort | null = null;

    onSort(event: TableLazyLoadEvent): void {
        this.sort = toTableSort(event);
    }
    @Input()
    summary: EntityProjectsSummary | null = null;
    @Input()
    projectTypes: ConfigurationEntry[] | null = [];
    @Input()
    projectStatuses: ConfigurationEntry[] | null = [];
    @Input()
    emptyText: string = 'Projects show up here once they are assigned.';

    protected readonly statusSeverity = statusSeverity;
    // The health is a tag under the name on a phone and a badge in its column otherwise; each is built only where shown
    protected readonly $phone = phoneLayout();

    getTypeLabel(typeId?: number): string {
        return resolveLabel(typeId, this.projectTypes);
    }

    getStatusLabel(status: string): string {
        return resolveLabel(status, this.projectStatuses);
    }

    readonly sortValue = (row: NonNullable<EntityProjectsSummary['projects']>[number], field: string): SortValue => {
        switch (field) {
            case 'status':
                return this.getStatusLabel(row.status ?? '');
            case 'health':
                return healthSortValue(row.health);
            default:
                return fieldValue(row, field);
        }
    };
}
