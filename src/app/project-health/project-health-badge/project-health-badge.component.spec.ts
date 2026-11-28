import {ComponentFixture, TestBed} from '@angular/core/testing';

import {ProjectHealthBadgeComponent} from './project-health-badge.component';
import {ContractStatus} from '../../generated/models/contract-status';
import {ProjectHealth} from '../../generated/models/project-health';
import {ProjectHealthArea} from '../../generated/models/project-health-area';
import {ProjectHealthCheckType} from '../../generated/models/project-health-check-type';
import {ProjectHealthLevel} from '../../generated/models/project-health-level';
import {ProjectHealthResult} from '../../generated/models/project-health-result';
import {provideTestDependencies} from '../../../testing/test-providers';

describe('ProjectHealthBadgeComponent', () => {
    let fixture: ComponentFixture<ProjectHealthBadgeComponent>;
    let element: HTMLElement;

    const atRisk: ProjectHealth = {
        projectId: 1, level: ProjectHealthLevel.PROBLEMS,
        checks: [{
            type: ProjectHealthCheckType.CONTRACT_SIGNED, area: ProjectHealthArea.CONTRACT, result: ProjectHealthResult.FAILED,
            items: [{contractStatus: ContractStatus.TERMINATED}]
        }, {
            type: ProjectHealthCheckType.STAGE_DEADLINES_SET, area: ProjectHealthArea.STAGES, result: ProjectHealthResult.PASSED,
            items: []
        }]
    };

    function show(health: ProjectHealth | undefined): void {
        fixture.componentRef.setInput('health', health);
        fixture.detectChanges();
    }

    const badge = () => element.querySelector<HTMLElement>('[role=img]');

    beforeEach(() => {
        TestBed.configureTestingModule({imports: [ProjectHealthBadgeComponent], providers: provideTestDependencies()});
        fixture = TestBed.createComponent(ProjectHealthBadgeComponent);
        element = fixture.nativeElement;
    });

    afterEach(() => document.querySelectorAll('.p-tooltip').forEach(tooltip => tooltip.remove()));

    it('shows the number of issues and says what they are for screen readers', () => {
        show(atRisk);
        expect(badge()!.getAttribute('aria-label')).toBe('1 problem');
        expect(badge()!.textContent!.trim()).toBe('1');
        expect(badge()!.tabIndex).toBe(0);
    });

    it('shows the issues on keyboard focus, without the passed checks', () => {
        show(atRisk);
        badge()!.dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        const tooltip = document.querySelector('.p-tooltip')!;
        expect(tooltip.textContent).toContain('Problems');
        expect(tooltip.textContent).toContain('Contract terminated');
        expect(tooltip.textContent).not.toContain('Every open stage has a deadline');
    });

    it('shows no number on a project without issues, and that its checks passed', () => {
        show({projectId: 1, level: ProjectHealthLevel.NO_ISSUES, checks: [atRisk.checks![1], atRisk.checks![1]]});
        expect(badge()!.getAttribute('aria-label')).toBe('No issues');
        expect(badge()!.textContent!.trim()).toBe('');
        expect(fixture.componentInstance.$passedText()).toBe('All 2 checks passed');
    });

    it('shows a dash for a project that is not checked and for health that could not be loaded', () => {
        show({projectId: 1, level: ProjectHealthLevel.NOT_CHECKED, checks: []});
        expect(badge()!.getAttribute('aria-label')).toBe('Not checked');
        expect(badge()!.classList).toContain('pi-minus');
        show(undefined);
        expect(badge()!.getAttribute('aria-label')).toBe('Health unavailable');
    });

    it('shows a dash, not an error, for a level or check from another version of the backend', () => {
        show({projectId: 1, level: 'AT_RISK' as ProjectHealthLevel, checks: [
            {type: 'UNKNOWN_CHECK' as ProjectHealthCheckType, result: ProjectHealthResult.FAILED, items: []}]});
        expect(badge()!.getAttribute('aria-label')).toBe('Not checked');
        expect(badge()!.classList).toContain('pi-minus');
    });
});
