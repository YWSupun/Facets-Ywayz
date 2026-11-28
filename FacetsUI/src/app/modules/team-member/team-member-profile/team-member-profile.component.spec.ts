import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { TeamMemberProfileComponent } from './team-member-profile.component';
import { TeamMemberService } from '../services/team-member.service';
import { EventTeamMemberService } from '../services/event-team-member.service';
import { LookupsService } from 'src/app/core/services/lookups.service';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { ModalService } from 'src/app/core/services/modal.service';
import { AuthService } from '../../auth/services/auth.service';

describe('TeamMemberProfileComponent - Edit Profile save', () => {
  const calls: string[] = [];
  const successes: string[] = [];
  const errors: any[] = [];
  const navigations: any[] = [];
  let uploadResult: () => Observable<any>;
  let c: TeamMemberProfileComponent;

  beforeEach(() => {
    calls.length = 0; successes.length = 0; errors.length = 0; navigations.length = 0;
    uploadResult = () => of({});
    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [TeamMemberProfileComponent],
      providers: [
        { provide: TeamMemberService, useValue: {
            updateTeamMember: () => { calls.push('update'); return of({}); },
            uploadImage: () => { calls.push('photo'); return uploadResult(); },
          } },
        { provide: EventTeamMemberService, useValue: {} },
        { provide: LookupsService, useValue: {} },
        { provide: ToasterService, useValue: {
            successfullyUpdated: (m: string) => successes.push(m), error: (e: any) => errors.push(e), success: (m: string) => successes.push(m), warning: () => { } } },
        { provide: ModalService, useValue: {} },
        { provide: AuthService, useValue: { hasPermissionAuthorization: () => true } },
        { provide: Router, useValue: { navigate: (x: any) => navigations.push(x) } },
        { provide: ActivatedRoute, useValue: {} },
      ],
    }).overrideComponent(TeamMemberProfileComponent, { set: { template: '', templateUrl: undefined, styleUrls: [] } });

    c = TestBed.createComponent(TeamMemberProfileComponent).componentInstance;
    c.updateTeamMemberForm();
    c.countries = [{ key: 'c-lk', value: 'Sri Lanka' }];
    c.teamMemberForm.patchValue({ firstName: 'A', lastName: 'B', countryId: 'Sri Lanka', passCategoryId: 'pc-1', mobileNumber: '0771234567' });
    c.isEdit = true;
  });

  it('waits for the photo upload before reporting success and navigating', () => {
    c.fileList = [new File(['x'], 'p.png')];
    c.updateTeamMember('tm-1');
    expect(calls).toEqual(['update', 'photo']);
    expect(successes.length).toBe(1);
    expect(navigations).toEqual([['admin/team-member']]);
    expect(c.isEdit).toBe(false);
  });

  it('does not report success or navigate when the photo upload fails, and keeps the edit form open', () => {
    c.fileList = [new File(['x'], 'p.png')];
    uploadResult = () => throwError(() => ({ errors: [{ key: 'file', value: ['Blocked'] }] }));
    c.updateTeamMember('tm-1');
    expect(successes.length).toBe(0);
    expect(navigations.length).toBe(0);
    expect(c.isEdit).toBe(true);
    expect(c.isBlocked).toBe(false);
    expect(JSON.stringify(errors[0])).toContain('Photo upload failed');
  });

  it('details only (no new photo): no upload, existing photo untouched', () => {
    c.updateTeamMember('tm-1');
    expect(calls).toEqual(['update']);
    expect(navigations.length).toBe(1);
  });
});
