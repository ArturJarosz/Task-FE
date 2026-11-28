import {ComponentFixture, TestBed} from '@angular/core/testing';

import {ProjectHealthCardComponent} from './project-health-card.component';
import {ProjectHealth} from '../../generated/models/project-health';
import {ProjectHealthArea} from '../../generated/models/project-health-area';
import {ProjectHealthCheckType} from '../../generated/models/project-health-check-type';
import {ProjectHealthLevel} from '../../generated/models/project-health-level';
import {ProjectHealthResult} from '../../generated/models/project-health-result';
import {provideTestDependencies} from '../../../testing/test-providers';

describe('ProjectHealthCardComponent', () => {
    let fixture: ComponentFixture<ProjectHealthCardComponent>;
    let element: HTMLElement;

    const {FAILED, WARNING, PASSED} = ProjectHealthResult;
    const health: ProjectHealth = {
        projectId: 7, level: ProjectHealthLevel.PROBLEMS,
        checks: [
            {type: ProjectHealthCheckType.CONTRACT_SIGNED, area: ProjectHealthArea.CONTRACT, result: PASSED, items: []},
            {
                type: ProjectHealthCheckType.CONTRACT_DEADLINE, area: ProjectHealthArea.CONTRACT, result: FAILED,
                items: [{date: '2026-09-17', result: FAILED}]
            },
            {
                type: ProjectHealthCheckType.STAGE_DEADLINES_SET, area: ProjectHealthArea.STAGES, result: WARNING,
                items: [{itemId: 8, name: 'Concept', result: WARNING}]
            }
        ]
    };

    function show(shown: ProjectHealth | undefined): void {
        fixture.componentRef.setInput('health', shown);
        fixture.detectChanges();
    }

    beforeEach(() => {
        TestBed.configureTestingModule({imports: [ProjectHealthCardComponent], providers: provideTestDependencies()});
        fixture = TestBed.createComponent(ProjectHealthCardComponent);
        fixture.componentRef.setInput('projectId', 7);
        element = fixture.nativeElement;
    });

    it('lists the checks by area, issues first, and leaves out areas without checks', () => {
        show(health);
        expect(Array.from(element.querySelectorAll('h4')).map(heading => heading.textContent!.trim())).toEqual(['Contract', 'Stages']);
        const contractChecks = Array.from(element.querySelectorAll('ul')[0].querySelectorAll('li')).map(row => row.textContent);
        expect(contractChecks[0]).toContain('Contract deadline passed');
        expect(contractChecks[1]).toContain('Contract status in order');
        expect(element.querySelector('p-tag')!.textContent).toContain('Problems');
    });

    it('links issues to where they can be fixed, and passed checks to nothing', () => {
        show(health);
        let edits = 0;
        fixture.componentInstance.editContract.subscribe(() => edits++);
        const contractLinks = element.querySelectorAll('ul')[0].querySelectorAll<HTMLElement>('a, button');
        expect(contractLinks.length).toBe(1);
        contractLinks[0].click();
        expect(edits).toBe(1);
        expect(element.querySelector('a')!.getAttribute('href')).toBe('/projects/7/stages/8');
    });

    it('leaves out checks from another version of the backend', () => {
        show({...health, checks: [...health.checks!, {type: 'UNKNOWN_CHECK' as ProjectHealthCheckType,
            area: ProjectHealthArea.ACTIVITY, result: FAILED, items: []}]});
        expect(Array.from(element.querySelectorAll('h4')).map(heading => heading.textContent!.trim())).toEqual(['Contract', 'Stages']);
    });

    it('is hidden when the project is not checked', () => {
        show({projectId: 7, level: ProjectHealthLevel.NOT_CHECKED, checks: []});
        expect(element.classList).toContain('hidden');
        show(health);
        expect(element.classList).not.toContain('hidden');
    });

    it('shows skeletons until the health comes with the project', () => {
        show(undefined);
        expect(element.querySelector('p-skeleton')).not.toBeNull();
        show(health);
        expect(element.querySelector('p-skeleton')).toBeNull();
    });
});
