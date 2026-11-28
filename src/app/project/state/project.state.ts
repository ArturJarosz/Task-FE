import {AppState} from "../../state/app.store";
import {Project} from "../../generated/models/project";
import {patchState, signalStore, withComputed, withMethods, withState} from "@ngrx/signals";
import {rxMethod} from "@ngrx/signals/rxjs-interop";
import {catchError, concatMap, EMPTY, of, pipe, switchMap, tap} from "rxjs";
import {ProjectRestService} from "../rest/project-rest.service";
import {computed, inject} from "@angular/core";
import {format} from "date-fns";
import {MessageService} from "primeng/api";
import {MessageSeverity} from "../../shared/message";
import {runSave} from "../../shared/utils/save-utils";
import {ProjectCreate} from "../../generated/models/project-create";
import {FinancialDataStore} from "../../finance/project-financial-summary/state/financial-data.state";
import {ClientStore} from "../../client/state/client.state";
import {ArchitectStore} from "../../architect/state/architect.state";

export interface ProjectState extends AppState {
    error: string,
    projects: Project[],
    project: Project | null,
    projectId: number | undefined,
    projectsNeedRefresh: boolean,
    projectNeedsRefresh: boolean,
    projectLoadFailed: boolean,
    projectsLoadFailed: boolean,
    // Day the project and the list were loaded on: they carry each project's health, which the backend works out for
    // that day, so they load again on a later day
    projectLoadedOn: string | null,
    projectsLoadedOn: string | null,
    // The project's details are being saved
    saving: boolean,
}

export const initialState: ProjectState = {
    error: '',
    projects: [],
    project: null,
    projectId: undefined,
    projectsNeedRefresh: true,
    projectNeedsRefresh: true,
    projectLoadFailed: false,
    projectsLoadFailed: false,
    projectLoadedOn: null,
    projectsLoadedOn: null,
    saving: false,
}

const today = () => format(new Date(), 'yyyy-MM-dd');

export const ProjectStore = signalStore(
    {providedIn: 'root'},
    withState(initialState),
    withComputed(({project}) => ({
        projectName: computed(() => {
            if (project()) {
                return project()!.name!;
            }
            return '';
        })
    })),
    withComputed(({project}) => ({
        projectHasSupervision: computed(() => project()?.supervision != null)
    })),
    // The client and architect lists show project counts and values, so they go stale with the projects
    withMethods((store, clientStore = inject(ClientStore), architectStore = inject(ArchitectStore)) => ({
        setProjectsNeedRefresh(): void {
            patchState(store, {projectsNeedRefresh: true});
            clientStore.setClientsNeedRefresh();
            architectStore.setArchitectsNeedRefresh();
        },
        // Contracts, stages, installments, logged time and supervision visits change a project's health, which the
        // project and the list carry, so the stores of those call this after a change
        setProjectHealthNeedsRefresh(): void {
            patchState(store, {projectNeedsRefresh: true});
            this.setProjectsNeedRefresh();
        },
    })),
    withMethods((store, projectRestService = inject(ProjectRestService), messageService = inject(MessageService),
                 financialDataStore = inject(FinancialDataStore)) => ({
        setProjectId(projectId: number) {
            if (store.projectId() != projectId) {
                financialDataStore.setProjectSummaryNeedsRefresh();
                this.setProjectNeedsRefresh();
            }
            patchState(store, {projectId: projectId});
        },
        setProjectNeedsRefresh(): void {
            patchState(store, {projectNeedsRefresh: true})
        },
        loadProject: rxMethod<{}>(
            pipe(
                tap(() => patchState(store, {projectLoadFailed: false})),
                switchMap(() => {
                    if (store.projectNeedsRefresh() || store.projectLoadedOn() !== today()) {
                        const loadedOn = today();
                        return projectRestService.getProject(store.projectId()!)
                            .pipe(
                                tap(project => patchState(store,
                                    {project: project, projectNeedsRefresh: false, projectLoadedOn: loadedOn})),
                                // The REST service already shows the error toast; keep the stream alive for the next load
                                catchError(() => {
                                    patchState(store, {projectLoadFailed: true});
                                    return EMPTY;
                                })
                            )
                    }
                    return of({});
                })
            )
        ),
        loadProjects: rxMethod<{}>(
            pipe(
                tap(() => patchState(store, {projectsLoadFailed: false})),
                switchMap(() => {
                    if (store.projectsNeedRefresh() || store.projectsLoadedOn() !== today()) {
                        const loadedOn = today();
                        return projectRestService.getProjects()
                            .pipe(
                                tap(projects => patchState(store,
                                    {projects: projects, projectsNeedRefresh: false, projectsLoadedOn: loadedOn})),
                                // The REST service already shows the error toast; keep the stream alive for the next load
                                catchError(() => {
                                    patchState(store, {projectsLoadFailed: true});
                                    return EMPTY;
                                })
                            )
                    }
                    return of({});
                })
            )
        ),
        createProject: rxMethod<{ projectCreate: ProjectCreate }>(
            pipe(
                switchMap(({projectCreate}) => {
                    return projectRestService.createProject(projectCreate)
                        .pipe(
                            tap(project => {
                                store.setProjectsNeedRefresh();
                                messageService.add({
                                    severity: MessageSeverity.SUCCESS,
                                    summary: `Project created.`,
                                    detail: `New project: '${project.name}' was created.`
                                });
                            }),
                            catchError(() => EMPTY)
                        )
                })
            )
        ),
        updateProject: rxMethod<{ project: Project, afterSave?: () => void }>(
            pipe(
                concatMap(({project, afterSave}) => runSave(
                    projectRestService.updateProject(store.projectId()!, project),
                    saving => patchState(store, {saving}), project => {
                        store.setProjectsNeedRefresh();
                        patchState(store,
                            {projectNeedsRefresh: true, project: project});
                        messageService.add({
                            severity: MessageSeverity.SUCCESS,
                            summary: `Project updated.`,
                            detail: `Project ${project.name} was updated.`
                        });
                    }, afterSave))
            )
        ),
        removeProject: rxMethod<{}>(
            pipe(
                switchMap(() => {
                    return projectRestService.removeProject(store.projectId()!)
                        .pipe(
                            tap(() => {
                                store.setProjectsNeedRefresh();
                                // Its finances are removed with it
                                financialDataStore.setProjectFinancialDataNeedsUpdate();
                                messageService.add({
                                    severity: MessageSeverity.SUCCESS,
                                    summary: `Project removed.`,
                                    detail: `A project with id: ${store.projectId()} was removed.`
                                });
                            }),
                            catchError(() => EMPTY)
                        )
                })
            )
        ),
        refreshProjectById(projectId: number): void {
            patchState(store, {projectId: projectId, projectNeedsRefresh: true});
            this.loadProject({});
        },
    }))
)
