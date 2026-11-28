using Xunit;
using Ardalis.Specification;
using Facets.Core.Common.Interfaces;
using Facets.Core.Common.Validators;
using Facets.Core.Passes.Interfaces;
using Facets.Core.TeamMembers.Entities;
using Facets.Core.TeamMembers.Interfaces;
using Facets.Core.TeamMembers.Services;
using Facets.SharedKernal.Interfaces;
using Moq;
using static Facets.SharedKernal.AppEnums;

namespace Facets.Core.Tests;

/// <summary>
/// Synthetic-data tests for the returning-member event assignment (no database, no storage).
/// </summary>
public class TeamMemberAssignToEventTests
{
    private static readonly Guid EventId = Guid.NewGuid();
    private static readonly Guid CategoryA = Guid.NewGuid();
    private static readonly Guid CategoryB = Guid.NewGuid();

    private static TeamMember NewMember() =>
        new(Title.Mr, "Test", "Member", "0771234567", "test@example.invalid", null, Guid.NewGuid(), "900000001V", null, null, VisitorIdentityType.NIC);

    private static (TeamMemberService service, Mock<ITeamMemberRepository> repo) Create(TeamMember member)
    {
        var repo = new Mock<ITeamMemberRepository>();
        repo.Setup(r => r.GetTeamMemberBySpec(It.IsAny<ISpecification<TeamMember>>(), It.IsAny<CancellationToken>(), It.IsAny<bool>()))
            .ReturnsAsync(member);
        repo.Setup(r => r.SaveChangesAsync(It.IsAny<CancellationToken>())).ReturnsAsync(1);

        var service = new TeamMemberService(
            repo.Object,
            Mock.Of<IModelValidator>(),
            Mock.Of<IFileRespository>(),
            Mock.Of<IPassCategoryService>(),
            Mock.Of<ILoggedInUserService>());
        return (service, repo);
    }

    [Fact]
    public async Task First_assignment_creates_a_single_event_row()
    {
        var member = NewMember();
        var (service, repo) = Create(member);

        var result = await service.AssignTeamMemberToEvent(member.Id, EventId, CategoryA, CancellationToken.None);

        Assert.True(result.Success);
        Assert.Single(member.TeamMemberEvents);
        repo.Verify(r => r.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Retrying_an_already_completed_assignment_succeeds_without_a_duplicate_row_or_event()
    {
        var member = NewMember();
        member.AssignTeamMemberEvent(EventId, CategoryA);
        var row = member.TeamMemberEvents.Single();
        var domainEventsBefore = row.DomainEvents.Count();
        var (service, repo) = Create(member);

        var result = await service.AssignTeamMemberToEvent(member.Id, EventId, CategoryA, CancellationToken.None);

        Assert.True(result.Success);
        Assert.Single(member.TeamMemberEvents);
        Assert.Equal(domainEventsBefore, row.DomainEvents.Count());
        repo.Verify(r => r.SaveChangesAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Active_assignment_with_a_different_category_is_rejected()
    {
        var member = NewMember();
        member.AssignTeamMemberEvent(EventId, CategoryA);
        var (service, _) = Create(member);

        var result = await service.AssignTeamMemberToEvent(member.Id, EventId, CategoryB, CancellationToken.None);

        Assert.False(result.Success);
        Assert.Equal(CategoryA, member.TeamMemberEvents.Single().PassCategoryId);
    }

    [Fact]
    public async Task Cancelled_registration_is_reactivated_with_the_newly_selected_category_and_one_domain_event()
    {
        var member = NewMember();
        member.AssignTeamMemberEvent(EventId, CategoryA);
        var row = member.TeamMemberEvents.Single();
        row.CancelTeamMemberFromEvent();
        var domainEventsBefore = row.DomainEvents.Count();
        var (service, _) = Create(member);

        var result = await service.AssignTeamMemberToEvent(member.Id, EventId, CategoryB, CancellationToken.None);

        Assert.True(result.Success);
        Assert.Single(member.TeamMemberEvents);
        Assert.Equal(TeamMemberStatus.Active, row.ActiveStatus);
        Assert.Equal(CategoryB, row.PassCategoryId);
        Assert.Equal(domainEventsBefore + 1, row.DomainEvents.Count());
    }

    [Fact]
    public async Task Unknown_member_returns_not_found()
    {
        var repo = new Mock<ITeamMemberRepository>();
        repo.Setup(r => r.GetTeamMemberBySpec(It.IsAny<ISpecification<TeamMember>>(), It.IsAny<CancellationToken>(), It.IsAny<bool>()))
            .ReturnsAsync((TeamMember?)null);
        var service = new TeamMemberService(repo.Object, Mock.Of<IModelValidator>(), Mock.Of<IFileRespository>(), Mock.Of<IPassCategoryService>(), Mock.Of<ILoggedInUserService>());

        var result = await service.AssignTeamMemberToEvent(Guid.NewGuid(), EventId, CategoryA, CancellationToken.None);

        Assert.False(result.Success);
    }
}
