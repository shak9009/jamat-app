import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Dimensions,
  Platform,
} from 'react-native';
import styles from '../styles/AdminAnalyticsChart.styles';
import Svg, {
  Rect,
  Circle,
  Path,
  Line,
  Text as SvgText,
  Defs,
  LinearGradient,
  Stop,
  G,
} from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function AdminAnalyticsChart({
  stats = { users: 142, admins: 1, masterAdmins: 1 },
  usersList = [],
  rukuniyatStats = { total: 0, pending: 0, approved: 0, rejected: 0, monthly: [] },
}) {
  const [activeTab, setActiveTab] = useState('growth'); // 'growth' | 'rukuniyat' | 'roles' | 'activity'
  const [selectedMonthIndex, setSelectedMonthIndex] = useState(null);

  // Compute total accounts
  const totalUsers = stats.users || 0;
  const totalAdmins = stats.admins || 0;
  const totalMasterAdmins = stats.masterAdmins || 0;
  const totalAccounts = totalUsers + totalAdmins + totalMasterAdmins || 144;

  // 1. Process Monthly Registration Data (Rolling Past 6 Months ending with current month)
  const monthlyData = useMemo(() => {
    const now = new Date();
    const slots = [];
    const slotMap = {};

    for (let offset = 5; offset >= 0; offset -= 1) {
      const slotDate = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const year = slotDate.getFullYear();
      const monthIndex = slotDate.getMonth();
      const key = `${year}-${monthIndex}`;
      const label = slotDate.toLocaleString('en-US', { month: 'short' });
      const slot = { key, month: label, year, count: 0 };
      slots.push(slot);
      slotMap[key] = slot;
    }

    if (usersList && usersList.length > 0) {
      usersList.forEach(u => {
        if (!u.created_at) return;
        const d = new Date(u.created_at);
        if (Number.isNaN(d.getTime())) return;
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        if (slotMap[key]) {
          slotMap[key].count += 1;
        }
      });
    }

    return slots;
  }, [usersList]);

  // Peak month
  const peakMonth = useMemo(() => {
    return monthlyData.reduce((max, curr) => (curr.count > max.count ? curr : max), monthlyData[0]);
  }, [monthlyData]);

  // Max value for scaling chart
  const maxMonthlyCount = Math.max(...monthlyData.map(d => d.count), 10);

  // 2. Process Role Distribution
  const roleDistribution = useMemo(() => {
    const safeTotal = Math.max(totalAccounts, 1);
    return [
      {
        label: 'Users',
        count: totalUsers,
        percent: ((totalUsers / safeTotal) * 100).toFixed(1),
        color: '#3498db',
        icon: 'people',
      },
      {
        label: 'Local Admins',
        count: totalAdmins,
        percent: ((totalAdmins / safeTotal) * 100).toFixed(1),
        color: '#f39c12',
        icon: 'shield-checkmark',
      },
      {
        label: 'Master Admins',
        count: totalMasterAdmins,
        percent: ((totalMasterAdmins / safeTotal) * 100).toFixed(1),
        color: '#1b6b3c',
        icon: 'star',
      },
    ];
  }, [totalUsers, totalAdmins, totalMasterAdmins, totalAccounts]);

  // 3. Process Weekly Activity Data (Mon - Sun)
  const weeklyData = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const counts = { Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0 };

    if (usersList && usersList.length > 0) {
      usersList.forEach(u => {
        if (!u.created_at) return;
        const d = new Date(u.created_at);
        if (Number.isNaN(d.getTime())) return;
        const dayName = d.toLocaleString('en-US', { weekday: 'short' });
        if (counts[dayName] !== undefined) {
          counts[dayName] += 1;
        }
      });
    }

    return days.map(day => ({
      day,
      count: counts[day] || 0,
    }));
  }, [usersList]);

  const peakDay = useMemo(() => {
    return weeklyData.reduce((max, curr) => (curr.count > max.count ? curr : max), weeklyData[0]);
  }, [weeklyData]);

  const maxWeeklyCount = Math.max(...weeklyData.map(d => d.count), 10);

  // Chart dimensions
  const chartWidth = Math.min(SCREEN_WIDTH - 50, 420);
  const chartHeight = 180;
  const paddingX = 25;
  const paddingY = 25;
  const usableWidth = chartWidth - paddingX * 2;
  const usableHeight = chartHeight - paddingY * 2;

  // Generate SVG path for trendline
  const trendPoints = monthlyData.map((d, i) => {
    const x = paddingX + (i / (monthlyData.length - 1)) * usableWidth;
    const y = chartHeight - paddingY - (d.count / maxMonthlyCount) * usableHeight;
    return { x, y, count: d.count, month: d.month };
  });

  const linePath = trendPoints.reduce((acc, pt, i) => {
    return i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`;
  }, '');

  // Render Growth Chart
  const renderGrowthChart = () => (
    <View style={styles.chartWrapper}>
      <Svg width={chartWidth} height={chartHeight}>
        <Defs>
          <LinearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#1b6b3c" stopOpacity="0.9" />
            <Stop offset="100%" stopColor="#2ecc71" stopOpacity="0.3" />
          </LinearGradient>
          <LinearGradient id="barActiveGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#f39c12" stopOpacity="1" />
            <Stop offset="100%" stopColor="#e67e22" stopOpacity="0.5" />
          </LinearGradient>
          <LinearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#1b6b3c" stopOpacity="0.2" />
            <Stop offset="100%" stopColor="#1b6b3c" stopOpacity="0.0" />
          </LinearGradient>
        </Defs>

        {/* Subtle Horizontal Gridlines */}
        {[0, 0.5, 1].map((pct, idx) => {
          const y = chartHeight - paddingY - pct * usableHeight;
          const val = Math.round(pct * maxMonthlyCount);
          return (
            <G key={`grid-${idx}`}>
              <Line
                x1={paddingX}
                y1={y}
                x2={chartWidth - paddingX}
                y2={y}
                stroke="#e8edf2"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <SvgText
                x={paddingX - 4}
                y={y + 3}
                fill="#94a3b8"
                fontSize="9"
                fontWeight="600"
                textAnchor="end"
              >
                {val}
              </SvgText>
            </G>
          );
        })}

        {/* Vertical Bars */}
        {monthlyData.map((d, i) => {
          const barWidth = 24;
          const barHeight = Math.max(4, (d.count / maxMonthlyCount) * usableHeight);
          const x = paddingX + (i / (monthlyData.length - 1)) * usableWidth - barWidth / 2;
          const y = chartHeight - paddingY - barHeight;
          const isSelected = selectedMonthIndex === i;

          return (
            <G key={`bar-${d.month}`}>
              <Rect
                x={x}
                y={y}
                width={barWidth}
                height={barHeight}
                rx={6}
                fill={isSelected ? 'url(#barActiveGrad)' : 'url(#barGrad)'}
              />
              {/* Value label on top of bar if count > 0 */}
              {d.count > 0 && (
                <SvgText
                  x={x + barWidth / 2}
                  y={y - 6}
                  fill={isSelected ? '#d35400' : '#1b6b3c'}
                  fontSize="10"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  {d.count}
                </SvgText>
              )}
              {/* Month label on X axis */}
              <SvgText
                x={x + barWidth / 2}
                y={chartHeight - 8}
                fill={isSelected ? '#1b6b3c' : '#64748b'}
                fontSize="11"
                fontWeight={isSelected ? 'bold' : '600'}
                textAnchor="middle"
              >
                {d.month}
              </SvgText>
            </G>
          );
        })}

        {/* Trendline over bars */}
        <Path
          d={linePath}
          fill="none"
          stroke="#1b6b3c"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Dots on line */}
        {trendPoints.map((pt, i) => (
          <G key={`pt-${i}`}>
            <Circle
              cx={pt.x}
              cy={pt.y}
              r={selectedMonthIndex === i ? 6 : 4}
              fill="#fff"
              stroke={selectedMonthIndex === i ? '#e67e22' : '#1b6b3c'}
              strokeWidth="2.5"
            />
          </G>
        ))}
      </Svg>

      {/* Interactive Month Selector Bar */}
      <View style={styles.monthSelectorRow}>
        {monthlyData.map((d, i) => (
          <TouchableOpacity
            key={`btn-${d.month}`}
            style={[
              styles.monthPill,
              selectedMonthIndex === i && styles.monthPillActive,
            ]}
            onPress={() => setSelectedMonthIndex(selectedMonthIndex === i ? null : i)}
          >
            <Text
              style={[
                styles.monthPillText,
                selectedMonthIndex === i && styles.monthPillTextActive,
              ]}
            >
              {d.month}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Highlight Card if selected */}
      {selectedMonthIndex !== null && monthlyData[selectedMonthIndex] && (
        <View style={styles.selectedDetailCard}>
          <Ionicons name="calendar-outline" size={16} color="#1b6b3c" />
          <Text style={styles.selectedDetailText}>
            <Text style={{ fontWeight: 'bold' }}>
              {monthlyData[selectedMonthIndex].month} {monthlyData[selectedMonthIndex].year}:{' '}
            </Text>
            {monthlyData[selectedMonthIndex].count} users registered (
            {totalAccounts > 0 ? ((monthlyData[selectedMonthIndex].count / totalAccounts) * 100).toFixed(1) : '0.0'}% of total)
          </Text>
        </View>
      )}
    </View>
  );

  const renderRukuniyatChart = () => {
    const rkTotal = Number(rukuniyatStats?.total) || 0;
    const rkPending = Number(rukuniyatStats?.pending) || 0;
    const rkApproved = Number(rukuniyatStats?.approved) || 0;
    const rkRejected = Number(rukuniyatStats?.rejected) || 0;
    const rkMonthly =
      Array.isArray(rukuniyatStats?.monthly) && rukuniyatStats.monthly.length > 0
        ? rukuniyatStats.monthly
        : monthlyData.map((m) => ({ month: m.month, year: m.year, count: 0 }));
    const maxRk = Math.max(...rkMonthly.map((m) => Number(m.count) || 0), 10);
    const safeTotal = Math.max(rkTotal, 1);

    const statusRows = [
      { label: 'Approved', count: rkApproved, color: '#16a34a' },
      { label: 'Pending', count: rkPending, color: '#d97706' },
      { label: 'Rejected', count: rkRejected, color: '#dc2626' },
    ];

    const formatCompact = (val) => {
      const n = Number(val) || 0;
      if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
      return String(n);
    };

    return (
      <View style={styles.chartWrapper}>
        <Svg width={chartWidth} height={chartHeight}>
          <Defs>
            <LinearGradient id="rkBarGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#0c4324" stopOpacity="0.95" />
              <Stop offset="100%" stopColor="#d4af37" stopOpacity="0.55" />
            </LinearGradient>
          </Defs>

          {[0, 0.5, 1].map((pct, idx) => {
            const y = chartHeight - paddingY - pct * usableHeight;
            return (
              <G key={`rk-grid-${idx}`}>
                <Line
                  x1={paddingX}
                  y1={y}
                  x2={chartWidth - paddingX}
                  y2={y}
                  stroke="#e8edf2"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                <SvgText
                  x={paddingX - 4}
                  y={y + 3}
                  fill="#94a3b8"
                  fontSize="8.5"
                  fontWeight="600"
                  textAnchor="end"
                >
                  {formatCompact(Math.round(pct * maxRk))}
                </SvgText>
              </G>
            );
          })}

          {rkMonthly.map((d, i) => {
            const countVal = Number(d.count) || 0;
            const barWidth = 24;
            const barHeight = Math.max(4, (countVal / maxRk) * usableHeight);
            const divisor = Math.max(1, rkMonthly.length - 1);
            const x = paddingX + (i / divisor) * usableWidth - barWidth / 2;
            const y = chartHeight - paddingY - barHeight;

            return (
              <G key={`rk-bar-${d.month}-${i}`}>
                <Rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx={6}
                  fill="url(#rkBarGrad)"
                />
                {countVal > 0 ? (
                  <SvgText
                    x={x + barWidth / 2}
                    y={y - 5}
                    fill="#0c4324"
                    fontSize="8.5"
                    fontWeight="bold"
                    textAnchor="middle"
                  >
                    {formatCompact(countVal)}
                  </SvgText>
                ) : null}
                <SvgText
                  x={x + barWidth / 2}
                  y={chartHeight - 8}
                  fill="#64748b"
                  fontSize="10.5"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  {d.month}
                </SvgText>
              </G>
            );
          })}
        </Svg>

        <View style={styles.breakdownList}>
          {statusRows.map((row) => {
            const pct = ((row.count / safeTotal) * 100).toFixed(1);
            return (
              <View key={row.label} style={styles.breakdownItem}>
                <View style={styles.breakdownHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={[styles.dotIndicator, { backgroundColor: row.color }]} />
                    <Text style={styles.breakdownLabel}>{row.label}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={styles.breakdownCount}>
                      {row.count.toLocaleString('en-IN')}
                    </Text>
                    <Text style={styles.breakdownPercent}>({pct}%)</Text>
                  </View>
                </View>
                <View style={styles.progressBarTrack}>
                  <View
                    style={[
                      styles.progressBarFill,
                      {
                        width: `${Math.max(Number(pct), rkTotal > 0 ? 2 : 0)}%`,
                        backgroundColor: row.color,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  // Render Role Donut & Breakdown
  const renderRolesChart = () => {
    const size = 150;
    const strokeWidth = 18;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;

    // Calculate strokes for Donut
    let accumulatedAngle = 0;
    const slices = roleDistribution.map(role => {
      const fraction = role.count / Math.max(totalAccounts, 1);
      const strokeDashoffset = circumference * (1 - fraction);
      const rotation = (accumulatedAngle / totalAccounts) * 360;
      accumulatedAngle += role.count;
      return {
        ...role,
        strokeDasharray: `${fraction * circumference} ${circumference}`,
        strokeDashoffset,
        rotation,
      };
    });

    return (
      <View style={styles.rolesContainer}>
        {/* SVG Donut */}
        <View style={styles.donutWrapper}>
          <Svg width={size} height={size}>
            <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
              {/* Background circle track */}
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke="#eef2f6"
                strokeWidth={strokeWidth}
                fill="none"
              />
              {/* Users Arc (Blue) */}
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke="#3498db"
                strokeWidth={strokeWidth}
                strokeDasharray={`${(totalUsers / totalAccounts) * circumference} ${circumference}`}
                strokeDashoffset={0}
                fill="none"
                strokeLinecap="round"
              />
              {/* Admins Arc (Orange) */}
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke="#f39c12"
                strokeWidth={strokeWidth}
                strokeDasharray={`${(totalAdmins / totalAccounts) * circumference} ${circumference}`}
                strokeDashoffset={-((totalUsers / totalAccounts) * circumference)}
                fill="none"
                strokeLinecap="round"
              />
              {/* Master Admins Arc (Green) */}
              <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke="#1b6b3c"
                strokeWidth={strokeWidth}
                strokeDasharray={`${(totalMasterAdmins / totalAccounts) * circumference} ${circumference}`}
                strokeDashoffset={-(((totalUsers + totalAdmins) / totalAccounts) * circumference)}
                fill="none"
                strokeLinecap="round"
              />
            </G>
          </Svg>

          {/* Center Text inside Donut */}
          <View style={styles.donutCenter}>
            <Text style={styles.donutCenterNumber}>{totalAccounts}</Text>
            <Text style={styles.donutCenterLabel}>MEMBERS</Text>
          </View>
        </View>

        {/* Detailed Breakdown Rows */}
        <View style={styles.breakdownList}>
          {roleDistribution.map(role => (
            <View key={role.label} style={styles.breakdownItem}>
              <View style={styles.breakdownHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={[styles.dotIndicator, { backgroundColor: role.color }]} />
                  <Text style={styles.breakdownLabel}>{role.label}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={styles.breakdownCount}>{role.count}</Text>
                  <Text style={styles.breakdownPercent}>({role.percent}%)</Text>
                </View>
              </View>
              {/* Progress bar */}
              <View style={styles.progressBarTrack}>
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${Math.max(Number(role.percent), 3)}%`,
                      backgroundColor: role.color,
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      </View>
    );
  };

  // Render Weekly Activity Bar Chart
  const renderWeeklyChart = () => (
    <View style={styles.chartWrapper}>
      <Svg width={chartWidth} height={chartHeight}>
        <Defs>
          <LinearGradient id="weeklyBarGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#3498db" stopOpacity="0.9" />
            <Stop offset="100%" stopColor="#60a5fa" stopOpacity="0.4" />
          </LinearGradient>
          <LinearGradient id="weeklyPeakGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#1b6b3c" stopOpacity="1" />
            <Stop offset="100%" stopColor="#2ecc71" stopOpacity="0.6" />
          </LinearGradient>
        </Defs>

        {/* Gridlines */}
        {[0, 0.5, 1].map((pct, idx) => {
          const y = chartHeight - paddingY - pct * usableHeight;
          const val = Math.round(pct * maxWeeklyCount);
          return (
            <G key={`w-grid-${idx}`}>
              <Line
                x1={paddingX}
                y1={y}
                x2={chartWidth - paddingX}
                y2={y}
                stroke="#e8edf2"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <SvgText
                x={paddingX - 4}
                y={y + 3}
                fill="#94a3b8"
                fontSize="9"
                fontWeight="600"
                textAnchor="end"
              >
                {val}
              </SvgText>
            </G>
          );
        })}

        {/* Weekly Bars */}
        {weeklyData.map((d, i) => {
          const barWidth = 20;
          const isPeak = d.count === maxWeeklyCount && d.count > 0;
          const barHeight = Math.max(4, (d.count / maxWeeklyCount) * usableHeight);
          const x = paddingX + (i / (weeklyData.length - 1)) * usableWidth - barWidth / 2;
          const y = chartHeight - paddingY - barHeight;

          return (
            <G key={`w-bar-${d.day}`}>
              <Rect
                x={x}
                y={y}
                width={barWidth}
                height={barHeight}
                rx={5}
                fill={isPeak ? 'url(#weeklyPeakGrad)' : 'url(#weeklyBarGrad)'}
              />
              {d.count > 0 && (
                <SvgText
                  x={x + barWidth / 2}
                  y={y - 6}
                  fill={isPeak ? '#1b6b3c' : '#2563eb'}
                  fontSize="10"
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  {d.count}
                </SvgText>
              )}
              <SvgText
                x={x + barWidth / 2}
                y={chartHeight - 8}
                fill={isPeak ? '#1b6b3c' : '#64748b'}
                fontSize="11"
                fontWeight={isPeak ? 'bold' : '600'}
                textAnchor="middle"
              >
                {d.day}
              </SvgText>
            </G>
          );
        })}
      </Svg>

      <View style={styles.weeklyBadgeContainer}>
        <View style={styles.peakBadge}>
          <Ionicons name="flash" size={14} color="#1b6b3c" />
          <Text style={styles.peakBadgeText}>
            {peakDay && peakDay.count > 0
              ? `Peak Day: ${peakDay.day} (${peakDay.count} registrations)`
              : 'No registrations recorded yet'}
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Top Header Row with Icon & Title */}
      <View style={styles.headerRow}>
        <View style={styles.titleWithIcon}>
          <View style={styles.iconCircle}>
            <Ionicons name="bar-chart" size={18} color="#1b6b3c" />
          </View>
          <View>
            <Text style={styles.cardTitle}>Platform Analytics</Text>
            <Text style={styles.cardSubtitle}>Community growth & trajectory</Text>
          </View>
        </View>
      </View>

      {/* KPI Highlights Ribbon */}
      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>+{totalAccounts}</Text>
          <Text style={styles.kpiLabel}>Total Accounts</Text>
        </View>
        <View style={[styles.kpiCard, { borderColor: '#dcfce7', backgroundColor: '#f0fdf4' }]}>
          <Text style={[styles.kpiValue, { color: '#166534' }]}>
            {monthlyData[monthlyData.length - 1]?.count ?? 0}
          </Text>
          <Text style={[styles.kpiLabel, { color: '#15803d' }]}>
            {monthlyData[monthlyData.length - 1]?.month || 'This Month'} Additions
          </Text>
        </View>
        <View style={[styles.kpiCard, { borderColor: '#e0f2fe', backgroundColor: '#f0f9ff' }]}>
          <Text style={[styles.kpiValue, { color: '#0369a1' }]}>
            {totalAccounts > 0 ? ((totalUsers / totalAccounts) * 100).toFixed(1) : '0.0'}%
          </Text>
          <Text style={[styles.kpiLabel, { color: '#0284c7' }]}>User Share</Text>
        </View>
      </View>

      {/* Tab Switcher */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'growth' && styles.tabButtonActive]}
          onPress={() => setActiveTab('growth')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="trending-up"
            size={13}
            color={activeTab === 'growth' ? '#fff' : '#64748b'}
            style={{ marginRight: 3 }}
          />
          <Text style={[styles.tabButtonText, activeTab === 'growth' && styles.tabButtonTextActive]}>
            Users
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'rukuniyat' && styles.tabButtonActive]}
          onPress={() => setActiveTab('rukuniyat')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="card"
            size={13}
            color={activeTab === 'rukuniyat' ? '#fff' : '#64748b'}
            style={{ marginRight: 3 }}
          />
          <Text style={[styles.tabButtonText, activeTab === 'rukuniyat' && styles.tabButtonTextActive]}>
            Rukuniyat
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'roles' && styles.tabButtonActive]}
          onPress={() => setActiveTab('roles')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="pie-chart"
            size={13}
            color={activeTab === 'roles' ? '#fff' : '#64748b'}
            style={{ marginRight: 3 }}
          />
          <Text style={[styles.tabButtonText, activeTab === 'roles' && styles.tabButtonTextActive]}>
            Roles
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'activity' && styles.tabButtonActive]}
          onPress={() => setActiveTab('activity')}
          activeOpacity={0.8}
        >
          <Ionicons
            name="calendar"
            size={13}
            color={activeTab === 'activity' ? '#fff' : '#64748b'}
            style={{ marginRight: 3 }}
          />
          <Text style={[styles.tabButtonText, activeTab === 'activity' && styles.tabButtonTextActive]}>
            Weekly
          </Text>
        </TouchableOpacity>
      </View>

      {/* Main Chart Render */}
      <View style={styles.chartContent}>
        {activeTab === 'growth' && renderGrowthChart()}
        {activeTab === 'rukuniyat' && renderRukuniyatChart()}
        {activeTab === 'roles' && renderRolesChart()}
        {activeTab === 'activity' && renderWeeklyChart()}
      </View>
    </View>
  );
}
