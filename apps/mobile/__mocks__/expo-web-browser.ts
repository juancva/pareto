export const maybeCompleteAuthSession = jest.fn();
export const openAuthSessionAsync = jest.fn().mockResolvedValue({
  type: "success",
  url: "pareto://auth/callback?code=test-auth-code",
});
