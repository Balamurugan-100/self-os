import 'package:flutter/material.dart';
import '../api/api_client.dart';
import '../theme.dart';

const _statusLabels = {'to_learn': 'To learn', 'learning': 'Learning', 'learned': 'Learned'};

Color _statusDot(String status) {
  switch (status) {
    case 'learned':
      return Obsidian.mint;
    case 'learning':
      return Obsidian.amber;
    default:
      return Obsidian.inkMuted;
  }
}

class LearningScreen extends StatefulWidget {
  final ApiClient api;
  final VoidCallback onUnauthorized;

  const LearningScreen({super.key, required this.api, required this.onUnauthorized});

  @override
  State<LearningScreen> createState() => _LearningScreenState();
}

class _LearningScreenState extends State<LearningScreen> {
  List<Map<String, dynamic>> _topics = [];
  String? _activeTopicId;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = _topics.isEmpty;
      _error = null;
    });
    try {
      final res = await widget.api.get('/api/learning');
      final list = (res as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      if (mounted) {
        setState(() {
          _topics = list;
          if (_activeTopicId == null && list.isNotEmpty) _activeTopicId = '${list.first['id']}';
        });
      }
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _addTopic() async {
    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('New topic', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
            const SizedBox(height: 14),
            TextField(controller: titleCtrl, autofocus: true, decoration: const InputDecoration(hintText: 'Concept (e.g., Networking)')),
            const SizedBox(height: 12),
            TextField(controller: descCtrl, decoration: const InputDecoration(hintText: 'Focus note (optional)')),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () async {
                if (titleCtrl.text.trim().isEmpty) return;
                Navigator.pop(ctx);
                final created = await widget.api.post('/api/learning', {
                  'kind': 'topic',
                  'title': titleCtrl.text.trim(),
                  'description': descCtrl.text.trim(),
                });
                await _load();
                if (mounted && created is Map) setState(() => _activeTopicId = '${created['id']}');
              },
              child: const Text('Save topic'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _addBlock(String topicId) async {
    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final urlCtrl = TextEditingController();
    String status = 'learning';

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('New block', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
              const SizedBox(height: 14),
              TextField(controller: titleCtrl, autofocus: true, decoration: const InputDecoration(hintText: 'Sub-concept (e.g., DNS, TCP/IP)')),
              const SizedBox(height: 12),
              TextField(controller: descCtrl, maxLines: 2, decoration: const InputDecoration(hintText: 'What to learn (description, optional)')),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: status,
                decoration: const InputDecoration(labelText: 'Status'),
                items: const [
                  DropdownMenuItem(value: 'to_learn', child: Text('To learn')),
                  DropdownMenuItem(value: 'learning', child: Text('Learning')),
                  DropdownMenuItem(value: 'learned', child: Text('Learned')),
                ],
                onChanged: (v) => setSheet(() => status = v ?? 'learning'),
              ),
              const SizedBox(height: 12),
              TextField(controller: urlCtrl, decoration: const InputDecoration(hintText: 'Reference link (optional)')),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: () async {
                  if (titleCtrl.text.trim().isEmpty) return;
                  Navigator.pop(ctx);
                  await widget.api.post('/api/learning', {
                    'kind': 'block',
                    'topicId': topicId,
                    'title': titleCtrl.text.trim(),
                    'description': descCtrl.text.trim(),
                    'status': status,
                    'resourceUrl': urlCtrl.text.trim(),
                  });
                  await _load();
                },
                child: const Text('Save block'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _editBlock(Map<String, dynamic> block) async {
    final descCtrl = TextEditingController(text: '${block['description'] ?? ''}');
    final notesCtrl = TextEditingController(text: '${block['notes'] ?? ''}');
    final urlCtrl = TextEditingController(text: '${block['resourceUrl'] ?? ''}');
    String status = '${block['status'] ?? 'learning'}';

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text('${block['title']}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: status,
                  decoration: const InputDecoration(labelText: 'Status'),
                  items: const [
                    DropdownMenuItem(value: 'to_learn', child: Text('To learn')),
                    DropdownMenuItem(value: 'learning', child: Text('Learning')),
                    DropdownMenuItem(value: 'learned', child: Text('Learned')),
                  ],
                  onChanged: (v) => setSheet(() => status = v ?? 'learning'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: descCtrl,
                  maxLines: 2,
                  decoration: const InputDecoration(labelText: 'Description', hintText: 'What to learn in this block...'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: notesCtrl,
                  maxLines: 7,
                  decoration: const InputDecoration(labelText: 'Notes', hintText: 'Write what you learned...'),
                ),
                const SizedBox(height: 12),
                TextField(controller: urlCtrl, decoration: const InputDecoration(hintText: 'Link (optional)')),
                const SizedBox(height: 16),
                Row(
                  children: [
                    OutlinedButton(
                      onPressed: () async {
                        Navigator.pop(ctx);
                        await widget.api.delete('/api/learning?kind=block&id=${Uri.encodeComponent('${block['id']}')}');
                        await _load();
                      },
                      child: const Text('Delete', style: TextStyle(color: Obsidian.coral)),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: FilledButton(
                        onPressed: () async {
                          Navigator.pop(ctx);
                          await widget.api.patch('/api/learning', {
                            'kind': 'block',
                            'id': '${block['id']}',
                            'description': descCtrl.text.trim(),
                            'status': status,
                            'notes': notesCtrl.text,
                            'resourceUrl': urlCtrl.text.trim(),
                          });
                          await _load();
                        },
                        child: const Text('Save notes'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final activeTopic = _topics.where((t) => '${t['id']}' == _activeTopicId).firstOrNull ?? _topics.firstOrNull;
    final blocks = activeTopic != null
        ? ((activeTopic['blocks'] as List?) ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList()
        : <Map<String, dynamic>>[];

    return Scaffold(
      appBar: AppBar(
        title: const Text('Learning'),
        actions: [
          IconButton(
            tooltip: 'New topic',
            onPressed: _addTopic,
            icon: const Icon(Icons.create_new_folder_outlined, size: 19, color: Obsidian.inkSecondary),
          ),
          const SizedBox(width: 4),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: activeTopic == null ? _addTopic : () => _addBlock('${activeTopic['id']}'),
        child: const Icon(Icons.add_rounded),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(strokeWidth: 2, color: Obsidian.inkSecondary))
          : _error != null
              ? ObsidianEmpty(icon: Icons.cloud_off_rounded, title: 'Unable to load', subtitle: _error!, actionLabel: 'Retry', onAction: _load)
              : _topics.isEmpty
                  ? ObsidianEmpty(icon: Icons.notes_rounded, title: 'No topics yet', subtitle: 'Create a concept like Networking and split it into blocks.', actionLabel: 'Add topic', onAction: _addTopic)
                  : RefreshIndicator(
                      color: Obsidian.ink,
                      backgroundColor: Obsidian.surface,
                      onRefresh: _load,
                      child: ListView(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: const EdgeInsets.fromLTRB(20, 4, 20, 96),
                        children: [
                          ObsidianTabs(
                            items: _topics.map((t) => ('${t['id']}', '${t['title']}')).toList(),
                            selected: activeTopic != null ? '${activeTopic['id']}' : '',
                            onSelected: (v) => setState(() => _activeTopicId = v),
                          ),
                          const SizedBox(height: 16),
                          if (activeTopic != null) ...[
                            SectionLabel(
                              label: '${blocks.where((b) => b['status'] == 'learned').length}/${blocks.length} learned',
                              actionLabel: 'Delete topic',
                              onAction: () async {
                                await widget.api.delete('/api/learning?kind=topic&id=${Uri.encodeComponent('${activeTopic['id']}')}');
                                _activeTopicId = null;
                                await _load();
                              },
                            ),
                            if (blocks.isEmpty)
                              const ObsidianEmpty(icon: Icons.notes_rounded, title: 'No blocks yet', subtitle: 'Tap + to split this topic into concepts.')
                            else
                              ObsidianGroup(
                                children: blocks.map((b) {
                                  final status = '${b['status'] ?? 'to_learn'}';
                                  final desc = '${b['description'] ?? ''}'.trim();
                                  final notes = '${b['notes'] ?? ''}'.trim();
                                  return GestureDetector(
                                    behavior: HitTestBehavior.opaque,
                                    onTap: () => _editBlock(b),
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                                      child: Row(
                                        children: [
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment: CrossAxisAlignment.start,
                                              children: [
                                                Text('${b['title']}', style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w500)),
                                                const SizedBox(height: 3),
                                                Text(
                                                  desc.isNotEmpty
                                                      ? desc
                                                      : notes.isNotEmpty
                                                          ? notes
                                                          : 'Add description or notes...',
                                                  maxLines: 1,
                                                  overflow: TextOverflow.ellipsis,
                                                  style: const TextStyle(fontSize: 12.5, color: Obsidian.inkMuted),
                                                ),
                                              ],
                                            ),
                                          ),
                                          const SizedBox(width: 12),
                                          DotTag(label: _statusLabels[status] ?? 'To learn', color: _statusDot(status)),
                                        ],
                                      ),
                                    ),
                                  );
                                }).toList(),
                              ),
                          ],
                        ],
                      ),
                    ),
    );
  }
}
