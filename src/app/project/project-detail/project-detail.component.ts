import {ConnectedEventsComponent} from "../../calendar/connected-events/connected-events.component";
import {ProjectHistoryComponent} from "../project-history/project-history.component";
import {
    ChangeDetectionStrategy,
    Component,
    EventEmitter,
    inject,
    Input,
    OnChanges,
    Output,
    signal,
    SimpleChanges,
    viewChild,
    WritableSignal
} from '@angular/core';
import {FormGroup, ReactiveFormsModule} from "@angular/forms";
import {startOfToday} from "date-fns";
import {ProjectContractForm, ProjectCreateForm, ProjectFormProvider} from "../form/project-form-provider";
import {avatarColor, initials, resolveLabel} from "../../shared/utils/label-utils";
import {clientDisplayName} from "../../client/model/client";
import {Architect} from "../../generated/models/architect";
import {Project} from "../../generated/models/project";
import {Installment} from "../../generated/models/installment";
import {ProjectHealthCardComponent} from "../../project-health/project-health-card/project-health-card.component";
import {
    ConfigurationEntry,
    Contract,
    ContractStatus,
    InstallmentType,
    ProjectStatus,
    ProjectTimeSummary
} from "../../generated/models";
import {ContractStore} from "../contract-status/state/contract.store";
import {toDateIfExists, toTimeZoneString} from "../../shared/utils/date-utils";
import {changedFields, showErrors} from "../../shared/utils/form-utils";
import {InstallmentForm, InstallmentFormProvider} from "../../finance/installment/form/installment-form-provider";
import {InstallmentPaymentFieldsComponent} from "../../finance/installment/installment-payment-fields/installment-payment-fields.component";
import {FieldComponent, LoadErrorComponent, PageCrumb, PageHeaderComponent} from "../../shared";
import {statusSeverity} from "../../shared/status-severity";
import {StageListShellComponent} from "../../stage/stage-list-shell/stage-list-shell.component";
import {ProjectTimelineComponent} from "../project-timeline/project-timeline.component";
import {ProjectTimeSummaryComponent} from "../project-time-summary/project-time-summary.component";
import {ProjectFinancialDetailShellComponent} from "../../finance/project-financial-summary/project-financial-detail-shell/project-financial-detail-shell.component";
import {SelectModule} from "primeng/select";
import {DatePickerModule} from "primeng/datepicker";
import {ButtonModule} from "primeng/button";
import {InputTextModule} from "primeng/inputtext";
import {Textarea} from "primeng/textarea";
import {TagModule} from "primeng/tag";
import {DialogModule} from "primeng/dialog";
import {MenuModule} from "primeng/menu";
import {SkeletonModule} from "primeng/skeleton";
import {CurrencyPipe, DatePipe} from "@angular/common";
import {RouterLink, RouterLinkActive} from "@angular/router";
import {TooltipModule} from "primeng/tooltip";
import {MenuItem} from "primeng/api";

export type ProjectDetailView = 'overview' | 'stages' | 'timeline' | 'finance' | 'events';

export interface ProjectPerson {
    initials: string;
    name: string;
    role: string;
    route: (string | number)[];
    avatarClass: string;
}

// afterSave closes the dialog, so it stays open with what was typed when saving fails
export interface ProjectUpdate {
    project: Project;
    afterSave: () => void;
}

type ProjectFormValue = ReturnType<FormGroup<ProjectCreateForm>['getRawValue']>;

export type ContractDateField = 'signingDate' | 'startDate' | 'endDate' | 'deadline';

// The dates the backend keeps for each status: an offer isn't signed yet, and a finished contract only gets its end
// date. The contract dialog shows and sends only these
export const CONTRACT_DATE_FIELDS: Record<ContractStatus, ContractDateField[]> = {
    [ContractStatus.OFFER]: ['deadline'],
    [ContractStatus.REJECTED]: [],
    [ContractStatus.ACCEPTED]: [],
    [ContractStatus.SIGNED]: ['signingDate', 'startDate', 'deadline'],
    [ContractStatus.TERMINATED]: ['endDate'],
    [ContractStatus.COMPLETED]: ['endDate'],
};

// Semicircle gauge in the Payments card: arc of radius 80, so its length is PI * 80
const GAUGE_ARC_LENGTH = Math.PI * 80;

@Component({
    selector: 'project-detail',
    templateUrl: './project-detail.component.html',
    styleUrls: ['./project-detail.component.less'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: true,
    imports: [ProjectHealthCardComponent, ConnectedEventsComponent, ProjectHistoryComponent, LoadErrorComponent, FieldComponent, PageHeaderComponent, StageListShellComponent, ProjectTimelineComponent, ProjectTimeSummaryComponent, ProjectFinancialDetailShellComponent, SelectModule, DatePickerModule, ButtonModule, InputTextModule, Textarea, TagModule, DialogModule, MenuModule, SkeletonModule, ReactiveFormsModule, RouterLink, RouterLinkActive, CurrencyPipe, DatePipe, TooltipModule, InstallmentPaymentFieldsComponent]
})
export class ProjectDetailComponent implements OnChanges {
    @Input()
    project!: Project | null;
    @Input()
    loadFailed: boolean = false;
    @Input()
    architects!: Architect[] | null;
    @Input()
    projectStatuses!: ConfigurationEntry[] | null;
    @Input()
    contractStatuses!: ConfigurationEntry[] | null;
    @Input()
    projectTypes!: ConfigurationEntry[] | null;
    @Input()
    stageStatuses: ConfigurationEntry[] | null = [];
    @Input()
    installments: Installment[] | null = [];
    @Input()
    installmentsLoadFailed: boolean = false;
    // Null while the installments are loading or failed to load
    @Input()
    hasDeposit: boolean | null = null;
    @Input()
    view: ProjectDetailView = 'overview';
    @Input()
    timeSummary: ProjectTimeSummary | null = null;
    @Input()
    timeSummaryLoading: boolean = false;
    @Input()
    timeSummaryLoadFailed: boolean = false;
    // The project's details are being saved
    @Input()
    saving: boolean = false;
    @Output()
    reloadEvent: EventEmitter<void> = new EventEmitter<void>();
    @Output()
    reloadTimeSummaryEvent: EventEmitter<void> = new EventEmitter<void>();
    @Output()
    reloadInstallmentsEvent: EventEmitter<void> = new EventEmitter<void>();
    @Output()
    updateProjectEvent: EventEmitter<ProjectUpdate> = new EventEmitter<ProjectUpdate>();
    @Output()
    removeProjectEvent: EventEmitter<void> = new EventEmitter<void>();

    readonly contractStore = inject(ContractStore)
    private readonly installmentFormProvider = inject(InstallmentFormProvider);
    protected readonly statusSeverity = statusSeverity;

    projectDetailsForm!: FormGroup<ProjectCreateForm>;
    resolvedProjectStatusLabel: string = '';
    resolvedContractStatusLabel: string = '';
    resolvedProjectTypeLabel: string = '';
    architectName: string = '';
    clientName: string = '';
    people: ProjectPerson[] = [];

    paidValue: number = 0;
    outstandingValue: number = 0;
    paidPercent: number = 0;
    installmentsSummary: string = '';
    readonly gaugeArcLength = GAUGE_ARC_LENGTH;
    crumbs: PageCrumb[] = [];

    availableProjectStatuses: ConfigurationEntry[] = [];
    availableContractStatuses: ConfigurationEntry[] = [];

    // Raw form value (contract included) from the last fill, to tell which part of the form changed
    initialProjectValue!: ProjectFormValue;

    formInitialized: boolean = false;

    // Signals, as a save closes the dialogs once the backend answers, outside of any event of this OnPush component
    readonly showContractDialog = signal(false);
    // The deposit, required to sign the contract in the dialog
    depositForm: FormGroup<InstallmentForm> = this.createDepositForm();
    // The backend refuses payment dates in the future. Set when the dialog opens, so a page left open overnight
    // still allows today
    latestPaymentDate: Date = startOfToday();
    readonly showProjectDialog = signal(false);
    // Counts the openings of the dialogs: a save sent from an earlier opening (cancelled while saving) must not close
    // the dialog opened after it
    private dialogOpening = 0;

    readonly history = viewChild.required(ProjectHistoryComponent);
    readonly actions: MenuItem[] = [
        {label: 'History', icon: 'pi pi-history', command: () => this.history().open()},
        {separator: true},
        {label: 'Delete project', icon: 'pi pi-trash', command: () => this.onDelete()}
    ];

    constructor(private formProvider: ProjectFormProvider) {
    }

    ngOnChanges(changes: SimpleChanges): void {
        if (!this.formInitialized) {
            this.projectDetailsForm = this.formProvider.getProjectDetailForm();
            this.initialProjectValue = structuredClone(this.projectDetailsForm.getRawValue());
            this.formInitialized = true;
        }
        if (this.project && changes['project']) {
            this.contractStore.setContractId(this.project?.contract!.id!);
            this.resetForm();
            this.resolvePeople();
            this.crumbs = [
                {label: 'Home', route: ['/home']},
                {label: 'Projects', route: ['/projects']},
                {label: this.project.name ?? ''}
            ];
        }
        if (this.project && (changes['project'] || changes['installments'])) {
            this.resolvePayments();
        }
        if (this.project) {
            this.resolveLabels();
            this.resolveAvailableStatuses();
        }
    }

    resetForm(): void {
        this.fillFormData();
        this.initialProjectValue = structuredClone(this.projectDetailsForm.getRawValue());
        this.projectDetailsForm.markAsPristine();
    }

    fillFormData(): void {
        if (this.projectDetailsForm === undefined || !this.project) {
            return;
        }
        this.projectDetailsForm.patchValue({
            id: this.project.id,
            name: this.project.name,
            type: this.project.typeId != null ? String(this.project.typeId) : '',
            architectId: this.project.architect!.id,
            clientId: this.project.client!.id,
            status: this.project.status,
            note: this.project.note,
            startDate: toDateIfExists(this.project.startDate),
            endDate: toDateIfExists(this.project.endDate),
            contract: {
                id: this.project.contract!.id,
                offerValue: this.project.contract!.offerValue,
                status: this.project.contract!.status,
                signingDate: toDateIfExists(this.project.contract!.signingDate),
                startDate: toDateIfExists(this.project.contract!.startDate),
                endDate: toDateIfExists(this.project.contract!.endDate),
                deadline: toDateIfExists(this.project.contract!.deadline)
            }
        })
        this.projectDetailsForm.get('startDate')
            ?.disable();
        this.projectDetailsForm.get('endDate')
            ?.disable();
    }

    resolveLabels() {
        if (this.projectStatuses && this.projectStatuses.length > 0 && this.project?.status) {
            this.resolvedProjectStatusLabel = resolveLabel(this.project.status.toString(), this.projectStatuses!)
        }
        if (this.contractStatuses && this.contractStatuses.length > 0 && this.project?.contract?.status) {
            this.resolvedContractStatusLabel = resolveLabel(this.project.contract.status.toString(),
                this.contractStatuses!);
        }
        if (this.projectTypes && this.projectTypes.length > 0 && this.project?.typeId != null) {
            this.resolvedProjectTypeLabel = resolveLabel(this.project.typeId, this.projectTypes!)
        }

        this.architectName = `${this.project?.architect!.firstName} ${this.project?.architect!.lastName}`;
        let client = this.project?.client;
        this.clientName = client?.firstName ? `${client?.firstName} ${client?.lastName}` : `${client?.companyName}`;
    }

    resolvePeople() {
        let client = this.project?.client;
        let architect = this.project?.architect;
        this.people = [];
        if (architect) {
            let name = [architect.firstName, architect.lastName].filter(Boolean).join(' ');
            this.people.push({
                initials: initials(name), name: name, role: 'Architect', route: ['/architects', architect.id!],
                avatarClass: avatarColor('architect', architect.id)
            });
        }
        if (client) {
            let name = clientDisplayName(client);
            this.people.push({
                initials: initials(name), name: name, role: 'Client', route: ['/clients', client.id!],
                avatarClass: avatarColor('client', client.id)
            });
        }
    }

    resolvePayments() {
        let installments = this.installments ?? [];
        this.paidValue = installments.filter(installment => installment.paid)
            .reduce((sum, installment) => sum + (installment.value ?? 0), 0);
        let contractValue = this.project?.contract?.offerValue ?? 0;
        this.outstandingValue = Math.max(contractValue - this.paidValue, 0);
        this.paidPercent = contractValue > 0 ? Math.min(Math.round(this.paidValue / contractValue * 100), 100) : 0;
        let paidCount = installments.filter(installment => installment.paid).length;
        this.installmentsSummary = installments.length === 0
            ? 'No installments yet'
            : `${paidCount} of ${installments.length} installments paid`;
    }

    resolveAvailableStatuses() {
        if (!this.projectStatuses?.length || !this.contractStatuses?.length) {
            return;
        }
        this.availableProjectStatuses = [];
        let currentProjectStatus = this.projectStatuses!.find(
            (status) => status.id === this.project?.status!.toString())
        this.availableProjectStatuses.push(currentProjectStatus!);
        this.projectStatuses!.filter(
            entry => {
                let index = this.project?.nextStatuses!.indexOf(ProjectStatus[entry.id as keyof typeof ProjectStatus]);
                return index != undefined && index > -1;
            })
            .forEach(entry => this.availableProjectStatuses.push(entry));

        this.availableContractStatuses = [];
        let currentContractStatus = this.contractStatuses!.find(
            status => status.id === this.project?.contract!.status!.toString())
        this.availableContractStatuses.push(currentContractStatus!);
        this.contractStatuses!.filter(
            entry => {
                let index = this.project?.contract!.nextStatuses!.indexOf(
                    ContractStatus[entry.id as keyof typeof ContractStatus])
                return index !== undefined && index > -1;
            })
            .forEach(entry => this.availableContractStatuses.push(entry));
    }

    shouldUpdateContract(): boolean {
        if (this.projectDetailsForm.get('contract')?.pristine) {
            return false;
        }
        // Dates the selected status doesn't keep aren't sent, so changing them changes nothing
        const fields: (keyof ProjectFormValue['contract'])[] = ['status', 'offerValue', ...this.contractDateFields];
        return changedFields(this.initialProjectValue.contract, this.projectDetailsForm.getRawValue().contract, fields)
            .length > 0;
    }

    // The dates the status selected in the contract dialog keeps
    get contractDateFields(): ContractDateField[] {
        const status: ContractStatus | undefined = this.projectDetailsForm.get('contract.status')?.value;
        return status ? CONTRACT_DATE_FIELDS[status] : [];
    }

    shouldUpdateProject(): boolean {
        if (this.projectDetailsForm.pristine) {
            return false;
        }
        // The contract has its own dialog and save button
        const fields = (Object.keys(this.initialProjectValue) as (keyof ProjectFormValue)[])
            .filter(field => field !== 'contract');
        return changedFields(this.initialProjectValue, this.projectDetailsForm.getRawValue(), fields).length > 0;
    }

    isFieldInvalid(path: string): boolean {
        let control = this.projectDetailsForm.get(path);
        return !!control && control.invalid && (control.touched || control.dirty);
    }

    onEditContract(): void {
        this.resetForm();
        this.depositForm = this.createDepositForm();
        this.latestPaymentDate = startOfToday();
        this.dialogOpening++;
        this.showContractDialog.set(true);
    }

    // Signing in this dialog needs the deposit, unless the project already has one (a reopened contract). While that
    // is not known, the deposit is asked for: the backend refuses signing without one
    get depositRequired(): boolean {
        return this.hasDeposit !== true && this.project?.contract?.status !== ContractStatus.SIGNED
            && this.projectDetailsForm.get('contract.status')?.value === ContractStatus.SIGNED;
    }

    get canSaveContract(): boolean {
        return this.shouldUpdateContract() && (!this.depositRequired || this.depositForm.valid);
    }

    // A deposit is usually paid on the day the contract is signed
    onDepositPaidChange(paid: boolean): void {
        if (!paid || this.depositForm.controls.paymentDate.value) {
            return;
        }
        const signingDate: Date | undefined = this.projectDetailsForm.get('contract.signingDate')?.value;
        const signed = signingDate && !isNaN(signingDate.getTime()) && signingDate <= this.latestPaymentDate;
        this.depositForm.controls.paymentDate.setValue(signed ? signingDate : startOfToday());
    }

    onEditProject(): void {
        this.resetForm();
        this.dialogOpening++;
        this.showProjectDialog.set(true);
    }

    onCancelEdit(): void {
        this.showContractDialog.set(false);
        this.showProjectDialog.set(false);
        this.resetForm();
    }

    onContractUpdate(): void {
        // Disabled only while nothing changed: a missing deposit field shows its error instead
        if (this.depositRequired && showErrors(this.depositForm)) {
            return;
        }
        let contract: Contract = {...this.createContract(), deposit: this.depositRequired ? this.createDeposit() : undefined};
        const afterSave = this.closeAfterSave(this.showContractDialog);
        if (contract.status === this.project?.contract?.status) {
            this.contractStore.updateContract({contract, afterSave});
        } else {
            this.contractStore.changeStatus({contract, afterSave});
        }
    }

    onProjectUpdate(): void {
        // Disabled only while nothing changed: with something missing, saving shows every error instead
        if (showErrors(this.projectDetailsForm)) {
            return;
        }
        this.updateProjectEvent.emit({project: this.createProject(), afterSave: this.closeAfterSave(this.showProjectDialog)});
    }

    // Closes the dialog once its save worked, unless it was closed and opened again in the meantime
    private closeAfterSave(dialog: WritableSignal<boolean>): () => void {
        const opening = this.dialogOpening;
        return () => {
            if (opening === this.dialogOpening) {
                dialog.set(false);
            }
        };
    }

    createContract(): Contract {
        let contractForm: FormGroup<ProjectContractForm> = this.projectDetailsForm.get(
            'contract') as FormGroup<ProjectContractForm>;
        const fields = this.contractDateFields;
        const date = (field: ContractDateField) =>
            fields.includes(field) ? toTimeZoneString(contractForm.get(field)?.value) : undefined;
        return {
            id: contractForm.get('id')?.value,
            offerValue: contractForm.get('offerValue')!.value,
            status: contractForm.get('status')!.value,
            signingDate: date('signingDate'),
            startDate: date('startDate'),
            deadline: date('deadline'),
            endDate: date('endDate'),
        };
    }

    createDeposit(): Installment {
        const value = this.depositForm.getRawValue();
        return {
            type: InstallmentType.DEPOSIT,
            value: value.value,
            hasInvoice: value.hasInvoice,
            paid: value.paid,
            // A payment date only makes sense once the deposit is paid
            paymentDate: value.paid && value.paymentDate ? toTimeZoneString(value.paymentDate) : undefined,
            dueDate: value.dueDate ? toTimeZoneString(value.dueDate) : undefined,
        };
    }

    createProject(): Project {
        let project: Project;
        project = {
            name: this.projectDetailsForm.value.name,
            // the type is always sent (the current one when unchanged); an empty one goes as missing, which the
            // backend rejects, instead of as id 0
            typeId: this.projectDetailsForm.value.type ? Number(this.projectDetailsForm.value.type) : undefined,
            architect: {...this.project?.architect!, id: this.projectDetailsForm.value.architectId},
            note: this.projectDetailsForm.value.note!,
            // not edited here, but the backend sets it from the request and refuses removing it once the project has one
            startDate: this.project?.startDate
        }
        return project;
    }

    private createDepositForm(): FormGroup<InstallmentForm> {
        const form = this.installmentFormProvider.getNewInstallmentForm();
        // Empty, so turning Paid on dates the deposit on the signing day
        form.controls.paymentDate.setValue(null);
        return form;
    }

    get projectIcon(): string {
        // project types are named by users, so the icon follows the name
        return this.resolvedProjectTypeLabel?.toLowerCase().includes('house') ? 'pi pi-home' : 'pi pi-building';
    }

    get gaugeOffset(): number {
        return this.gaugeArcLength * (1 - this.paidPercent / 100);
    }

    onDelete() {
        this.removeProjectEvent.emit();
    }
}

