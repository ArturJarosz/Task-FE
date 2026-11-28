import {patchState, signalStore, withMethods, withState} from "@ngrx/signals";
import {rxMethod} from "@ngrx/signals/rxjs-interop";
import {inject} from "@angular/core";
import {MessageService} from "primeng/api";
import {catchError, EMPTY, pipe, switchMap, tap} from "rxjs";
import {runSave} from "../../shared/utils/save-utils";
import {AppState} from "../../state/app.store";
import {ProjectHealthSetting} from "../../generated/models/project-health-setting";
import {ProjectHealthRestService} from "../rest/project-health-rest.service";
import {MessageSeverity} from "../../shared/message";

export interface ProjectHealthSettingsState extends AppState {
    settings: ProjectHealthSetting[];
    settingsLoading: boolean;
    settingsLoadFailed: boolean;
    saving: boolean;
}

const initialState: ProjectHealthSettingsState = {
    settings: [],
    settingsLoading: false,
    settingsLoadFailed: false,
    saving: false
}

export const ProjectHealthSettingsStore = signalStore(
    {providedIn: 'root'},
    withState(initialState),
    withMethods((store, projectHealthRestService = inject(ProjectHealthRestService),
                 messageService = inject(MessageService)) => ({
        loadSettings: rxMethod<void>(
            pipe(
                tap(() => patchState(store, {settingsLoading: true, settingsLoadFailed: false})),
                switchMap(() => projectHealthRestService.getProjectHealthSettings()
                    .pipe(
                        tap(settings => patchState(store, {settings, settingsLoading: false})),
                        catchError(() => {
                            patchState(store, {settingsLoading: false, settingsLoadFailed: true});
                            return EMPTY;
                        })
                    ))
            )
        ),
        saveSettings: rxMethod<ProjectHealthSetting[]>(
            pipe(
                switchMap(settings => runSave(projectHealthRestService.updateProjectHealthSettings(settings),
                    saving => patchState(store, {saving}), saved => {
                        patchState(store, {settings: saved});
                        messageService.add({severity: MessageSeverity.SUCCESS, summary: 'Project health settings saved'});
                    }))
            )
        ),
    }))
)
