package kr.longrun;

import org.apache.ibatis.annotations.*;

@Mapper
interface PlayMapper {
    @Select("""
        SELECT jsonb_build_object(
            'revision', u.play_revision,
            'plays', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                'id', p.id, 'createdAt', p.created_at, 'problemOccurredAt', p.problem_occurred_at,
                'completedAt', p.completed_at, 'deletedAt', p.deleted_at, 'situation', p.situation,
                'cause', p.cause, 'problem', p.problem, 'response', p.response,
                'execution', jsonb_build_object('state', p.execution_state, 'explanation', p.execution_explanation),
                'result', jsonb_build_object('state', p.result_state, 'explanation', p.result_explanation),
                'stressChange', p.stress_change, 'controlChange', p.control_change,
                'nextAction', jsonb_build_object('state', p.next_action_state, 'content', p.next_action_content),
                'insight', p.insight
            ) ORDER BY p.id) FROM plays p WHERE p.user_id = u.id), '[]'::jsonb)
        )::text FROM users u WHERE u.id = CAST(#{userId} AS uuid)
        """)
    String snapshot(String userId);

    @Update("""
        UPDATE users SET play_revision = play_revision + 1
        WHERE id = CAST(#{userId} AS uuid) AND play_revision = #{revision}
        """)
    int advanceRevision(String userId, long revision);

    @Delete("DELETE FROM plays WHERE user_id = CAST(#{userId} AS uuid)")
    void clear(String userId);

    @Insert("""
        INSERT INTO plays (
            user_id, id, created_at, problem_occurred_at, completed_at, deleted_at, situation, cause,
            problem, response, execution_state, execution_explanation, result_state, result_explanation,
            stress_change, control_change, next_action_state, next_action_content, insight
        )
        SELECT CAST(#{userId} AS uuid), p->>'id', CAST(p->>'createdAt' AS timestamptz),
            CAST(p->>'problemOccurredAt' AS date), CAST(p->>'completedAt' AS timestamptz),
            CAST(p->>'deletedAt' AS timestamptz), p->>'situation', p->>'cause', p->>'problem', p->>'response',
            p->'execution'->>'state', p->'execution'->>'explanation', p->'result'->>'state',
            p->'result'->>'explanation', p->>'stressChange', p->>'controlChange',
            p->'nextAction'->>'state', p->'nextAction'->>'content', p->>'insight'
        FROM jsonb_array_elements(CAST(#{plays} AS jsonb)) AS record(p)
        """)
    void insertAll(String userId, String plays);
}
