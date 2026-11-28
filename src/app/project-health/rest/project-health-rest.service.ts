import {catchError, Observable} from "rxjs";
import {HttpClient} from "@angular/common/http";
import {MessageService} from "primeng/api";
import {Injectable} from "@angular/core";
import {AbstractRestService} from "../../shared/rest/abstract-rest.service";
import {environment} from "../../../environments/environment";
import {ProjectHealthSetting} from "../../generated/models/project-health-setting";

export abstract class ProjectHealthRestService {
    abstract getProjectHealthSettings(): Observable<ProjectHealthSetting[]>;

    abstract updateProjectHealthSettings(settings: ProjectHealthSetting[]): Observable<ProjectHealthSetting[]>;
}

@Injectable()
export class ProjectHealthRestServiceImpl extends AbstractRestService implements ProjectHealthRestService {
    private settingsUrl: string = `${environment.baseUrl}/project-health-settings`;

    constructor(private httpClient: HttpClient, private messageService: MessageService) {
        super();
    }

    getProjectHealthSettings(): Observable<ProjectHealthSetting[]> {
        return this.httpClient.get<ProjectHealthSetting[]>(this.settingsUrl)
            .pipe(
                catchError(error => this.handleError(error, this.messageService,
                    'Error loading project health settings'))
            );
    }

    updateProjectHealthSettings(settings: ProjectHealthSetting[]): Observable<ProjectHealthSetting[]> {
        return this.httpClient.put<ProjectHealthSetting[]>(this.settingsUrl, settings)
            .pipe(
                catchError(error => this.handleError(error, this.messageService,
                    'Error saving project health settings'))
            );
    }
}
