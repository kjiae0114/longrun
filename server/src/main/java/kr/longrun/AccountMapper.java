package kr.longrun;


import org.apache.ibatis.annotations.*;

@Mapper
interface AccountMapper {
    record Account(String id, String email, String passwordHash, String displayName) {}

    String COLUMNS = "id::text AS id, email, password_hash AS passwordHash, display_name AS displayName";

    @Select("SELECT " + COLUMNS + " FROM users WHERE email = #{email}")
    Account byEmail(String email);

    @Select("SELECT " + COLUMNS + " FROM users WHERE id = CAST(#{id} AS uuid)")
    Account byId(String id);

    @Insert("INSERT INTO users (id, email, password_hash) VALUES (CAST(#{id} AS uuid), #{email}, #{hash}) ON CONFLICT (email) DO NOTHING")
    int insert(String id, String email, String hash);

    @Update("UPDATE users SET display_name = #{name}, email = #{email} WHERE id = CAST(#{id} AS uuid)")
    int update(String id, String name, String email);

    @Delete("DELETE FROM users WHERE id = CAST(#{id} AS uuid) AND password_hash = #{hash}")
    int delete(String id, String hash);
}
