import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';

import { TeamMemberCreateComponent } from './team-member-create.component';
import { TeamMemberService } from '../services/team-member.service';
import { EventTeamMemberService } from '../services/event-team-member.service';
import { LookupsService } from 'src/app/core/services/lookups.service';
import { ToasterService } from 'src/app/core/services/toaster.service';
import { ModalService } from 'src/app/core/services/modal.service';
import { SharedService } from 'src/app/core/services/shared.service';
import { AuthService } from '../../auth/services/auth.service';
import { appConstant } from 'src/app/core/extensions/app-constants';
import { TeamMemberSearchModel } from '../models/team-member-search.model';

// Plain hand-written fakes (no framework spies) so the spec runs under Karma/Jasmine and Jest alike.
class FakeTeamMemberService {
  calls: string[] = [];
  updateArgs: any[] = [];
  uploadImageArgs: any[] = [];
  documentArgs: any[] = [];
  registerArgs: any[] = [];
  updateResult: () => Observable<any> = () => of({});
  uploadImageResult: () => Observable<any> = () => of({});
  uploadDocumentResult: () => Observable<any> = () => of({});
  registerResult: () => Observable<any> = () => of({ data: { id: 'new-id' } });

  updateTeamMember(id: string, model: any) { this.calls.push('update'); this.updateArgs.push({ id, model: { ...model } }); return this.updateResult(); }
  uploadImage(id: string, files: File[]) { this.calls.push('photo'); this.uploadImageArgs.push({ id, files }); return this.uploadImageResult(); }
  uploadDocument(id: string, form: FormData) { this.calls.push('attachments'); this.documentArgs.push({ id, form }); return this.uploadDocumentResult(); }
  register(model: any) { this.calls.push('register'); this.registerArgs.push({ ...model }); return this.registerResult(); }
  getTeamMemberDocuments(_id: string) { return of({ data: [] }); }
}

class FakeEventTeamMemberService {
  calls: any[] = [];
  result: () => Observable<any> = () => of({});
  assignEventAndPassCategory(model: any) { this.calls.push({ ...model }); return this.result(); }
}

class FakeLookups {
  getPassCategories() { return of({ data: [{ key: 'pc-1', value: 'Media' }, { key: 'pc-2', value: 'Crew' }] }); }
  getCountries() { return of({ data: [{ key: 'c-lk', value: 'Sri Lanka' }, { key: 'c-in', value: 'India' }] }); }
}

class FakeToaster {
  successes: string[] = []; warnings: string[] = []; errors: any[] = [];
  success(m: string) { this.successes.push(m); }
  warning(m: string) { this.warnings.push(m); }
  error(e: any) { this.errors.push(e); }
  successfullyUpdated(m: string) { this.successes.push(m); }
}

class FakeRouter { navigations: any[] = []; navigate(c: any) { this.navigations.push(c); return Promise.resolve(true); } }

class FakeAuth {
  denied = new Set<string>();
  hasPermissionAuthorization(perms: string[]) { return perms.some(p => !this.denied.has(p)); }
}

function member(overrides: Partial<TeamMemberSearchModel> = {}): TeamMemberSearchModel {
  return Object.assign(new TeamMemberSearchModel(), {
    isRegisteredToFacets: true, firstName: 'Test', lastName: 'Member', nicNumber: '900000001V', passportNumber: '',
    phoneNumber: '0771234567', mobileNumber: '0771234567', email: 'test@example.invalid', teamMemberId: 'tm-1',
    countryId: 'c-lk', passCategoryId: 'pc-1', imageURL: 'https://blob.invalid/old-photo.png', status: 'None', identityType: 'NIC',
  } as any, overrides);
}

const file = (name: string) => new File(['x'], name, { type: 'image/png' });

describe('TeamMemberCreateComponent - returning member save', () => {
  let c: TeamMemberCreateComponent;
  let svc: FakeTeamMemberService;
  let assign: FakeEventTeamMemberService;
  let toaster: FakeToaster;
  let router: FakeRouter;
  let auth: FakeAuth;

  beforeEach(() => {
    localStorage.setItem(appConstant.selectedEventId, 'event-1');
    svc = new FakeTeamMemberService(); assign = new FakeEventTeamMemberService();
    toaster = new FakeToaster(); router = new FakeRouter(); auth = new FakeAuth();

    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [TeamMemberCreateComponent],
      providers: [
        { provide: TeamMemberService, useValue: svc },
        { provide: EventTeamMemberService, useValue: assign },
        { provide: LookupsService, useValue: new FakeLookups() },
        { provide: ToasterService, useValue: toaster },
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: auth },
        { provide: ModalService, useValue: {} },
        { provide: SharedService, useValue: {} },
        { provide: ActivatedRoute, useValue: {} },
      ],
    }).overrideComponent(TeamMemberCreateComponent, { set: { template: '', templateUrl: undefined, styleUrls: [] } });

    c = TestBed.createComponent(TeamMemberCreateComponent).componentInstance;
    c.ngOnInit();
  });

  it('returning member with updated details AND a new photo: details -> photo -> assign, success only at the end', () => {
    c.patchTeamMember(member());
    c.teamMemberForm.patchValue({ firstName: 'Changed' });
    const photo = file('new.png');
    c.getFiles([photo]);

    c.saveReturningMember();

    expect(svc.calls).toEqual(['update', 'photo']);
    expect(svc.updateArgs[0].id).toBe('tm-1');
    expect(svc.updateArgs[0].model.firstName).toBe('Changed');
    expect(svc.uploadImageArgs[0].files[0]).toBe(photo);
    expect(assign.calls.length).toBe(1);
    expect(assign.calls[0]).toEqual({ teamMemberId: 'tm-1', passCategoryId: 'pc-1', eventId: 'event-1' });
    expect(toaster.successes.length).toBe(1);
    expect(router.navigations).toEqual([['admin/team-member']]);
  });

  it('returning member with no changes: only the event assignment is sent and the existing photo is kept', () => {
    c.patchTeamMember(member());
    c.saveReturningMember();

    expect(svc.calls).toEqual([]);
    expect(assign.calls.length).toBe(1);
    expect(c.createTeamMemberModel.imageURL).toBe('https://blob.invalid/old-photo.png');
    expect(router.navigations.length).toBe(1);
  });

  it('returning member with updated details but no new photo: details + assign, photo untouched', () => {
    c.patchTeamMember(member());
    c.teamMemberForm.patchValue({ mobileNumber: '0779999999' });
    c.saveReturningMember();

    expect(svc.calls).toEqual(['update']);
    expect(svc.uploadImageArgs.length).toBe(0);
    expect(assign.calls.length).toBe(1);
    expect(c.createTeamMemberModel.imageURL).toBe('https://blob.invalid/old-photo.png');
  });

  it('changing only the pass category does not call the profile update endpoint', () => {
    c.patchTeamMember(member());
    c.teamMemberForm.patchValue({ passCategoryId: 'pc-2' });
    c.saveReturningMember();

    expect(svc.calls).toEqual([]);
    expect(assign.calls[0].passCategoryId).toBe('pc-2');
  });

  it('new member registration still requires a photo and registers + assigns', () => {
    c.patchTeamMember(member({ teamMemberId: '' as any, imageURL: '' as any }));
    expect(c.isUpdate).toBe(false);

    c.create();
    expect(svc.calls).toEqual([]);
    expect(toaster.warnings).toContain('Profile pic is required');

    c.getFiles([file('first.png')]);
    c.create();
    expect(svc.calls[0]).toBe('register');
    expect(assign.calls[0].teamMemberId).toBe('new-id');
    expect(svc.calls).toContain('photo');
  });

  it('searching members consecutively clears the previous member photo, attachments and id', () => {
    c.patchTeamMember(member({ teamMemberId: 'tm-A' }));
    c.getFiles([file('a.png')]);
    c.getNICFiles([file('nic-a.png')]);
    c.getOtherFiles([file('other-a.png')]);

    c.patchTeamMember(member({ teamMemberId: 'tm-B', firstName: 'Bee', imageURL: 'https://blob.invalid/b.png' }));

    expect(c.teamMemberId).toBe('tm-B');
    expect(c.fileList).toEqual([]);
    expect(c.nicFileList).toEqual([]);
    expect(c.otherFileList).toEqual([]);
    expect(c.createTeamMemberModel.imageURL).toBe('https://blob.invalid/b.png');

    c.saveReturningMember();
    expect(svc.uploadImageArgs.length).toBe(0); // A's photo can never be uploaded for B
    expect(assign.calls[0].teamMemberId).toBe('tm-B');
  });

  it('a new search start clears the previous member immediately; a new (unregistered) member has no stale id', () => {
    c.patchTeamMember(member({ teamMemberId: 'tm-A' }));
    c.getFiles([file('a.png')]);
    c.resetMemberState();
    expect(c.teamMemberId).toBeNull();
    expect(c.fileList).toEqual([]);
    expect(c.isUpdate).toBe(false);

    c.patchTeamMember(member({ teamMemberId: null as any }));
    expect(c.teamMemberId).toBeNull();
    expect(c.isUpdate).toBe(false);
  });

  it('failed photo upload: nothing is reported as success, no assignment, and retry does not repeat completed steps', () => {
    c.patchTeamMember(member());
    c.teamMemberForm.patchValue({ firstName: 'Changed' });
    c.getFiles([file('new.png')]);
    svc.uploadImageResult = () => throwError(() => ({ errors: [{ key: 'file', value: ['Storage unavailable'] }] }));

    c.saveReturningMember();

    expect(svc.calls).toEqual(['update', 'photo']);
    expect(assign.calls.length).toBe(0);
    expect(toaster.successes.length).toBe(0);
    expect(router.navigations.length).toBe(0);
    expect(JSON.stringify(toaster.errors[0])).toContain('Photo upload failed');
    expect(c.isBlocked).toBe(false);

    svc.uploadImageResult = () => of({});
    c.saveReturningMember();

    expect(svc.calls).toEqual(['update', 'photo', 'photo']); // details NOT re-sent
    expect(assign.calls.length).toBe(1);
    expect(router.navigations.length).toBe(1);
  });

  it('failed assignment then retry assigns exactly once and does not re-upload the photo', () => {
    c.patchTeamMember(member());
    c.getFiles([file('new.png')]);
    assign.result = () => throwError(() => ({ errors: [{ key: 'eventId', value: ['Server error'] }] }));

    c.saveReturningMember();
    expect(router.navigations.length).toBe(0);
    expect(JSON.stringify(toaster.errors[0])).toContain('Assign to event failed');

    assign.result = () => of({});
    c.saveReturningMember();
    expect(svc.calls).toEqual(['photo']); // photo uploaded once, not repeated on retry
    expect(assign.calls.length).toBe(2); // 1 failed attempt + 1 successful attempt
    expect(router.navigations.length).toBe(1);
    expect(toaster.successes.length).toBe(1);
  });

  it('unauthorized photo upload is blocked before anything is saved', () => {
    auth.denied = new Set(['teamMemberRegistration.register', 'teamMemberRegistration.update', (c.superAdminPermissions as any).all]);
    c.patchTeamMember(member());
    c.getFiles([file('new.png')]);
    c.saveReturningMember();

    expect(svc.calls).toEqual([]);
    expect(assign.calls.length).toBe(0);
    expect(toaster.warnings.some(w => w.includes('permission'))).toBe(true);
    expect(router.navigations.length).toBe(0);
  });

  it('user with only the Update claim may upload the photo (no Register needed)', () => {
    auth.denied = new Set(['teamMemberRegistration.register']);
    auth.denied.add((c.superAdminPermissions as any).all);
    c.patchTeamMember(member());
    c.getFiles([file('new.png')]);
    c.saveReturningMember();
    expect(svc.calls).toEqual(['photo']);
  });

  it('existing attachments functionality: newly added NIC/other files are uploaded once, before the assignment', () => {
    c.patchTeamMember(member());
    c.getNICFiles([file('nic.png')]);
    c.getOtherFiles([file('other.pdf')]);
    c.saveReturningMember();

    expect(svc.calls).toEqual(['attachments']);
    const form = svc.documentArgs[0].form as FormData;
    expect(form.get('files[0].key')).toBe('nic');
    expect(form.get('files[1].key')).toBe('otherAttachment');
    expect(assign.calls.length).toBe(1);
  });

  it('duplicate submit while a save is in flight is ignored', () => {
    const pending = new Subject<any>();
    c.patchTeamMember(member());
    assign.result = () => pending;
    c.saveReturningMember();
    c.saveReturningMember();
    expect(assign.calls.length).toBe(1);
    pending.next({}); pending.complete();
    expect(router.navigations.length).toBe(1);
  });
});
