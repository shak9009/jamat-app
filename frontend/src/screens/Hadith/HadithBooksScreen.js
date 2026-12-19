import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import styles from '../../styles/HadithBooksScreen.styles';
import { HADITH_BOOKS } from '../../data/hadithBooks';
import { HADITH_TOPICS, HADITH_TOPIC_CATEGORIES } from '../../data/hadithTopics';
import { URDU_FONT_FAMILY } from '../../constants/fonts';
import HadithBookCover from '../../components/HadithBookCover';
import OfflineLibraryModal from '../../components/OfflineLibraryModal';
import {
  getOfflineBooksManifest,
  downloadBookOffline,
  deleteOfflineBook,
} from '../../services/hadithService';

export default function HadithBooksScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'topics' | 'zaeef' | 'offline'
  const [topicCategory, setTopicCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [offlineManifest, setOfflineManifest] = useState({});
  const [downloadingMap, setDownloadingMap] = useState({}); // { [bookId]: pct }
  const [previewBook, setPreviewBook] = useState(null);
  const [showOfflineModal, setShowOfflineModal] = useState(false);

  useEffect(() => {
    refreshOfflineManifest();
    const unsub = navigation?.addListener?.('focus', refreshOfflineManifest);
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [navigation]);

  const refreshOfflineManifest = async () => {
    const m = await getOfflineBooksManifest();
    setOfflineManifest(m);
  };

  const handleDownloadBook = async (book) => {
    if (downloadingMap[book.id] !== undefined) return;
    setDownloadingMap((prev) => ({ ...prev, [book.id]: 1 }));
    try {
      const entry = await downloadBookOffline(book.id, (pct) => {
        setDownloadingMap((prev) => ({ ...prev, [book.id]: pct }));
      });
      await refreshOfflineManifest();
      Toast.show({
        type: 'success',
        text1: 'Downloaded Offline',
        text2: `${book.shortName} (${entry.hadithCount} Ahadith) saved offline.`,
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Download Failed',
        text2: err?.message || 'Could not download book offline.',
      });
    } finally {
      setDownloadingMap((prev) => {
        const next = { ...prev };
        delete next[book.id];
        return next;
      });
    }
  };

  const handleDeleteOffline = (book) => {
    Alert.alert(
      'Remove Offline Copy',
      `Remove downloaded offline data for ${book.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            const next = await deleteOfflineBook(book.id);
            setOfflineManifest(next);
            Toast.show({ type: 'info', text1: 'Removed', text2: `${book.shortName} offline cache cleared.` });
          },
        },
      ]
    );
  };

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return HADITH_BOOKS.filter((b) => {
      if (activeTab === 'zaeef' && !b.hasZaeefGrades) return false;
      if (activeTab === 'offline' && !offlineManifest[b.id]) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.shortName.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.arabicTitle.includes(q) ||
        b.urduTitle.includes(q)
      );
    });
  }, [activeTab, searchQuery, offlineManifest]);

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rawQ = searchQuery.trim();
    return HADITH_TOPICS.filter((t) => {
      if (topicCategory !== 'all') {
        const matchesCat = t.category === topicCategory;
        const matchesUseFor = (t.useFor || []).some((u) => u.toLowerCase() === topicCategory);
        if (!matchesCat && !matchesUseFor) return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.urduTitle.includes(rawQ) ||
        t.unwanHint.toLowerCase().includes(q) ||
        (t.keywords || []).some((kw) => kw.toLowerCase().includes(q)) ||
        (t.references || []).some((r) => r.label.toLowerCase().includes(q))
      );
    });
  }, [topicCategory, searchQuery]);

  const renderTopicCard = ({ item }) => (
    <View style={styles.topicCard}>
      <View style={styles.topicHeaderRow}>
        <View style={styles.topicIconWrap}>
          <Ionicons name={item.icon || 'bookmark-outline'} size={20} color="#0a3d1f" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.topicTitle}>{item.title}</Text>
          <Text style={styles.topicUrduTitle}>{item.urduTitle}</Text>
        </View>
      </View>

      <View style={styles.topicTagRow}>
        {(item.useFor || []).map((tag) => (
          <View key={tag} style={styles.topicUseTag}>
            <Text style={styles.topicUseTagText}>{tag}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.topicUnwanHint}>{item.unwanHint}</Text>

      <View style={styles.topicRefWrap}>
        {(item.references || []).map((ref, idx) => (
          <TouchableOpacity
            key={`${item.id}-${ref.bookId}-${ref.sectionNumber}-${idx}`}
            style={styles.topicRefChip}
            activeOpacity={0.78}
            onPress={() =>
              navigation.navigate('HadithDetail', {
                bookId: ref.bookId,
                initialMode: 'chapters',
                initialSectionNumber: ref.sectionNumber,
                initialSearch: ref.search || '',
                topicTitle: item.title,
              })
            }
          >
            <Ionicons name="book-outline" size={12} color="#1b6b3c" />
            <Text style={styles.topicRefChipText} numberOfLines={1}>
              {ref.label}
            </Text>
            <Ionicons name="arrow-forward" size={12} color="#1b6b3c" />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const formatBytes = (bytes) => {
    const mb = (Number(bytes) || 0) / (1024 * 1024);
    return mb >= 0.1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round((Number(bytes) || 0) / 1024))} KB`;
  };

  const renderBookCard = ({ item }) => {
    const offlineEntry = offlineManifest[item.id];
    const dlProgress = downloadingMap[item.id];
    const isDownloading = dlProgress !== undefined;

    return (
      <TouchableOpacity
        style={styles.bookCard}
        activeOpacity={0.85}
        onPress={() =>
          navigation.navigate('HadithDetail', {
            bookId: item.id,
            initialMode: activeTab === 'zaeef' ? 'zaeef_only' : 'chapters',
          })
        }
      >
        <TouchableOpacity
          onPress={() => setPreviewBook(item)}
          activeOpacity={0.85}
        >
          <HadithBookCover book={item} width={78} height={112} resizeMode="stretch" />
        </TouchableOpacity>

        <View style={styles.bookInfo}>
          <View>
            <View style={styles.bookHeaderRow}>
              <Text style={styles.bookName} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.bookUrduName} numberOfLines={1}>{item.urduTitle}</Text>
            </View>
            <Text style={styles.bookAuthor} numberOfLines={1}>{item.author}</Text>

            <View style={styles.badgeRow}>
              <View style={[styles.authBadge, item.hasZaeefGrades && styles.authBadgeZaeef]}>
                <Text style={[styles.authBadgeText, item.hasZaeefGrades && styles.authBadgeTextZaeef]}>
                  {activeTab === 'zaeef' ? 'View Separated Zaeef' : item.authenticitySummary}
                </Text>
              </View>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>
                  {item.chaptersCount} Ch • {item.approxCount.toLocaleString()} Ahadith
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.downloadRow}>
            {isDownloading ? (
              <View style={[styles.downloadBtn, { flex: 1, justifyContent: 'center' }]}>
                <ActivityIndicator size="small" color="#1b6b3c" />
                <Text style={styles.downloadBtnText}>Downloading {dlProgress}%...</Text>
              </View>
            ) : offlineEntry ? (
              <>
                <View style={styles.offlineBadge}>
                  <Ionicons name="checkmark-circle" size={14} color="#166534" />
                  <Text style={styles.offlineBadgeText}>
                    Offline ({formatBytes(offlineEntry.sizeBytes)})
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleDeleteOffline(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="trash-outline" size={16} color="#dc2626" />
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                style={styles.downloadBtn}
                onPress={() => handleDownloadBook(item)}
                activeOpacity={0.75}
              >
                <Ionicons name="cloud-download-outline" size={15} color="#1b6b3c" />
                <Text style={styles.downloadBtnText}>Download Offline</Text>
              </TouchableOpacity>
            )}

            <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#1b6b3c', marginRight: 2 }}>
                Open
              </Text>
              <Ionicons name="chevron-forward" size={15} color="#1b6b3c" />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <View style={styles.container}>
        <View style={styles.heroBanner}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.heroTitle}>Hadith Kutub Library • کتبِ احادیث</Text>
            <Text style={styles.heroSub}>
              English, Roman English & Urdu • Number References • Zaeef Separated • Offline Download
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setShowOfflineModal(true)}
            activeOpacity={0.8}
            style={{
              backgroundColor: 'rgba(255,255,255,0.16)',
              paddingHorizontal: 10,
              paddingVertical: 8,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="cloud-download-outline" size={22} color="#d4af37" />
            <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700', marginTop: 2 }}>
              All Offline
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color="#6b7280" />
          <TextInput
            style={styles.searchInput}
            placeholder={
              activeTab === 'topics'
                ? 'Search Khutbah / Dars topic (Namaz, Tawheed, Parents...)'
                : 'Search book (Bukhari, Muslim, Tirmidhi...)'
            }
            placeholderTextColor="#9ca3af"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color="#9ca3af" />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabChip, activeTab === 'all' && styles.tabChipActive]}
            onPress={() => setActiveTab('all')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabChipText, activeTab === 'all' && styles.tabChipTextActive]}>
              All ({HADITH_BOOKS.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabChip, activeTab === 'topics' && styles.tabChipActive]}
            onPress={() => setActiveTab('topics')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabChipText, activeTab === 'topics' && styles.tabChipTextActive]}>
              Topics ({HADITH_TOPICS.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabChip, activeTab === 'zaeef' && styles.tabChipZaeefActive]}
            onPress={() => setActiveTab('zaeef')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabChipText, activeTab === 'zaeef' && styles.tabChipTextActive]}>
              Zaeef
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabChip, activeTab === 'offline' && styles.tabChipActive]}
            onPress={() => setActiveTab('offline')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabChipText, activeTab === 'offline' && styles.tabChipTextActive]}>
              Offline ({Object.keys(offlineManifest).length})
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'topics' && (
          <View>
            <View style={styles.topicInfoBanner}>
              <Ionicons name="megaphone-outline" size={19} color="#0a3d1f" />
              <Text style={styles.topicInfoText}>
                Khutbah, Dars & Program Unwan — Select a topic and tap any authentic Hadith reference to open it directly.
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.topicCategoryRow}
            >
              {HADITH_TOPIC_CATEGORIES.map((cat) => {
                const active = topicCategory === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.topicCatChip, active && styles.topicCatChipActive]}
                    onPress={() => setTopicCategory(cat.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.topicCatChipText, active && styles.topicCatChipTextActive]}>
                      {cat.label}
                    </Text>
                    <Text
                      style={{
                        fontFamily: URDU_FONT_FAMILY,
                        fontSize: 11,
                        color: active ? '#fef08a' : '#1b6b3c',
                        writingDirection: 'rtl',
                        marginLeft: 4,
                      }}
                    >
                      {cat.urdu}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {activeTab === 'zaeef' && (
          <View style={styles.zaeefNoticeBanner}>
            <Ionicons name="warning" size={20} color="#b45309" />
            <Text style={styles.zaeefNoticeText}>
              Zaeef (Weak) Ahadith are separated from Sahih/Hasan narrations with exact scholar grading (Al-Albani / Zubair Ali Zai) & Hadith numbers.
            </Text>
          </View>
        )}

        {activeTab === 'topics' ? (
          <FlatList
            data={filteredTopics}
            keyExtractor={(item) => item.id}
            renderItem={renderTopicCard}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Ionicons name="search-outline" size={44} color="#9ca3af" />
                <Text style={styles.emptyText}>
                  No Khutbah or Dars topics matched your search.
                </Text>
              </View>
            }
          />
        ) : (
          <FlatList
            data={filteredBooks}
            keyExtractor={(item) => item.id}
            renderItem={renderBookCard}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Ionicons name="book-outline" size={44} color="#9ca3af" />
                <Text style={styles.emptyText}>
                  {activeTab === 'offline'
                    ? 'No books downloaded yet. Tap "Download Offline" on any book.'
                    : 'No Hadith books matched your search.'}
                </Text>
              </View>
            }
          />
        )}
      </View>

      <Modal
        visible={Boolean(previewBook)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewBook(null)}
      >
        <TouchableOpacity
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.85)',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
          activeOpacity={1}
          onPress={() => setPreviewBook(null)}
        >
          {previewBook && (
            <View style={{ alignItems: 'center' }}>
              <HadithBookCover book={previewBook} width={260} height={375} resizeMode="contain" />
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 14 }}>
                {previewBook.name}
              </Text>
              {!!previewBook.urduTitle && (
                <Text style={[styles.bookUrduName, { color: '#fde047', fontSize: 18, marginTop: 4 }]}>
                  {previewBook.urduTitle}
                </Text>
              )}
              <Text style={{ color: '#ccebd7', fontSize: 12.5, marginTop: 4 }}>
                Tap anywhere to close
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </Modal>

      <OfflineLibraryModal
        visible={showOfflineModal}
        onClose={() => {
          setShowOfflineModal(false);
          refreshOfflineManifest();
        }}
        onStatusUpdated={() => refreshOfflineManifest()}
      />
    </SafeAreaView>
  );
}
