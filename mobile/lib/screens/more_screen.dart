import 'package:flutter/material.dart';
import '../api/api_client.dart';
import '../theme.dart';

class MoreScreen extends StatelessWidget {
  final ApiClient api;
  final VoidCallback onOpenGoals;
  final VoidCallback onOpenLearning;
  final VoidCallback onOpenReview;
  final VoidCallback onSignedOut;

  const MoreScreen({
    super.key,
    required this.api,
    required this.onOpenGoals,
    required this.onOpenLearning,
    required this.onOpenReview,
    required this.onSignedOut,
  });

  @override
  Widget build(BuildContext context) {
    final user = api.currentUser;

    return Scaffold(
      appBar: AppBar(title: const Text('More')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        children: [
          if (user != null) ...[
            ObsidianGroup(
              children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Row(
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: Obsidian.surfaceRaised,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: Obsidian.hairline),
                        ),
                        child: Text(
                          user.name.isNotEmpty ? user.name[0].toUpperCase() : 'U',
                          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(user.name, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
                            const SizedBox(height: 2),
                            Text(user.email, style: const TextStyle(fontSize: 12.5, color: Obsidian.inkMuted)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 24),
          ],
          const SectionLabel(label: 'Workspace'),
          ObsidianGroup(
            children: [
              _NavRow(
                icon: Icons.outlined_flag_rounded,
                title: 'Goals',
                subtitle: 'Now, long-term, and someday',
                onTap: onOpenGoals,
              ),
              _NavRow(
                icon: Icons.notes_rounded,
                title: 'Learning',
                subtitle: 'Concepts, blocks, and notes',
                onTap: onOpenLearning,
              ),
              _NavRow(
                icon: Icons.insights_rounded,
                title: 'Weekly Review',
                subtitle: 'Week-over-week trends & carry forward',
                onTap: onOpenReview,
              ),
            ],
          ),
          const SizedBox(height: 24),
          const SectionLabel(label: 'System'),
          ObsidianGroup(
            children: [
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                child: Row(
                  children: [
                    const Icon(Icons.dns_outlined, size: 18, color: Obsidian.inkMuted),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Endpoint', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
                          const SizedBox(height: 2),
                          Text(api.baseUrl, style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () async {
                  await api.signOut();
                  onSignedOut();
                },
                child: const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                  child: Row(
                    children: [
                      Icon(Icons.logout_rounded, size: 18, color: Obsidian.coral),
                      SizedBox(width: 14),
                      Text('Sign out', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: Obsidian.coral)),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _NavRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _NavRow({required this.icon, required this.title, required this.subtitle, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          children: [
            Icon(icon, size: 19, color: Obsidian.inkSecondary),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w500)),
                  const SizedBox(height: 2),
                  Text(subtitle, style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded, size: 18, color: Obsidian.inkMuted),
          ],
        ),
      ),
    );
  }
}
