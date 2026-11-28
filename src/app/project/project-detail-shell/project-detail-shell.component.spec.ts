import { ComponentFixture, TestBed } from '@angular/core/testing';

import {HttpTestingController} from '@angular/common/http/testing';
import {ActivatedRoute, convertToParamMap} from '@angular/router';
import {Project} from '../../generated/models/project';
import {ProjectHealthLevel} from '../../generated/models/project-health-level';
import { ProjectDetailShellComponent } from './project-detail-shell.component';
import {provideTestDependencies} from '../../../testing/test-providers';

describe('ProjectDetailShellComponent', () => {
  let component: ProjectDetailShellComponent;
  let fixture: ComponentFixture<ProjectDetailShellComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProjectDetailShellComponent],
      providers: provideTestDependencies()
    });
    fixture = TestBed.createComponent(ProjectDetailShellComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('ProjectDetailShellComponent health', () => {
  const project: Project = {id: 5, name: 'Lublin 01', architect: {id: 1}, client: {id: 2}, contract: {id: 3, nextStatuses: []},
    nextStatuses: [], health: {projectId: 5, level: ProjectHealthLevel.PROBLEMS, checks: []}};

  it('shows the health that comes with the project, without loading it on its own', () => {
    TestBed.configureTestingModule({
      imports: [ProjectDetailShellComponent],
      providers: [...provideTestDependencies(), {
        provide: ActivatedRoute, useValue: {snapshot: {paramMap: convertToParamMap({projectId: '5'}), data: {view: 'overview'}}}
      }]
    });
    const fixture = TestBed.createComponent(ProjectDetailShellComponent);
    fixture.detectChanges();
    const httpTesting = TestBed.inject(HttpTestingController);
    // The shell asks for the project twice on opening; the first request is cancelled
    httpTesting.match(request => request.url.endsWith('/projects/5')).filter(request => !request.cancelled)
      .forEach(request => request.flush(project));
    fixture.detectChanges();

    expect(httpTesting.match(request => request.url.includes('/health')).length).toBe(0);
    expect(fixture.nativeElement.querySelector('app-project-health-card')).not.toBeNull();
  });
});
