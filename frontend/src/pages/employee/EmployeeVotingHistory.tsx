import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { pollApi } from '../../lib/api';
import { formatIndiaDateTime } from '../../lib/date';
import { Poll } from '../../types';
import { Card, Button, PollLoadingScreen } from '../../components/ui';
import { History, CheckCircle2, ArrowRight, Lock, Calendar } from 'lucide-react';

export const EmployeeVotingHistory: React.FC = () => {
  const navigate = useNavigate();
  const [polls, setPolls] = useState<Poll[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    pollApi.getVotingHistory()
      .then((res) => setPolls(res))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <PollLoadingScreen fullScreen={false} subtitle="Loading your voting history..." />;
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0b241e] dark:text-white">
          Your Voting{' '}
          <span
            className="italic font-semibold text-[#1c7c5c] dark:text-[#b8fee6]"
            style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
          >
            History
          </span>
        </h1>
        <p className="text-sm text-[#546d64] dark:text-[#8eb0a5]">All surveys and company ballots you have participated in</p>
      </div>

      {polls.length === 0 ? (
        <Card className="p-12 text-center">
          <History className="w-12 h-12 mx-auto text-[#28a97d]/45 dark:text-[#9ef5d8]/45 mb-3" />
          <p className="text-base font-bold text-[#0b241e] dark:text-white">No voting history yet</p>
          <p className="text-xs text-[#546d64] dark:text-[#8eb0a5] mt-1">Vote in active polls to build your participation history.</p>
          <Button onClick={() => navigate('/employee')} className="mt-4">
            View Open Polls
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {polls.map((poll) => (
            <Card key={poll.id} className="p-5 hover:border-[#28a97d]/40 dark:hover:border-[#9ef5d8]/35 transition-colors">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-[#0e5a42] dark:text-[#9ef5d8] bg-[#d8f7ea] dark:bg-[#9ef5d8]/14 px-2 py-0.5 rounded-full border border-[#28a97d]/25 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Vote Recorded
                    </span>
                    {poll.anonymous_voting && (
                      <span className="text-[11px] font-bold text-[#7c3d1e] dark:text-[#f4be96] bg-[#fbe0d2] dark:bg-[#f4be96]/14 px-2 py-0.5 rounded-full border border-[#df8f65]/25 flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" /> Anonymous
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-[#0b241e] dark:text-white">{poll.title}</h3>
                  <p className="text-xs text-[#5c756c] dark:text-[#8eb0a5] flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Closed {formatIndiaDateTime(poll.end_datetime, true)}
                  </p>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => navigate(`/employee/polls/${poll.id}`)}
                  className="gap-1.5"
                >
                  <span>View Ballot</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#197a5a] dark:text-[#9ef5d8]" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
