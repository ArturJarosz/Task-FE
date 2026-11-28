import {ChangeDetectionStrategy, Component, input, output} from "@angular/core";
import {RouterLink} from "@angular/router";
import {HealthCheckRow} from "../model/project-health-texts";

// One health check: its result icon, what it found and, for an issue on the project page, where to fix it
@Component({
    selector: 'app-project-health-check',
    template: `
        <i [class]="check().result.icon + ' ' + check().result.colorClass + ' mt-1'" role="img"
           [attr.aria-label]="check().result.label"></i>
        <div class="min-w-0">
            <div class="text-gray-800">{{ check().text.title }}</div>
            @if (check().text.detail) {
                <div class="text-xs text-gray-500 break-words">{{ check().text.detail }}</div>
            }
            @if (check().link; as link) {
                @if (link.route) {
                    <a class="app-card-link" [routerLink]="link.route" [queryParams]="link.queryParams">{{ link.label }}</a>
                } @else {
                    <button type="button" class="app-card-link" (click)="editContract.emit()">{{ link.label }}</button>
                }
            }
        </div>`,
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterLink],
    host: {class: 'flex gap-2.5'}
})
export class ProjectHealthCheckComponent {
    readonly check = input.required<HealthCheckRow>();
    // The contract is edited in a dialog of the project page, so its link has no route
    readonly editContract = output<void>();
}
