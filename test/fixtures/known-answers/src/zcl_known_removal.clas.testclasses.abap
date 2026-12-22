CLASS ltc_test DEFINITION FINAL
  FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.

  PRIVATE SECTION.
    METHODS sorted_names FOR TESTING.
    METHODS first_person FOR TESTING.
    METHODS first_name FOR TESTING.
    METHODS countdown FOR TESTING.
ENDCLASS.


CLASS ltc_test IMPLEMENTATION.
  METHOD sorted_names.
    cl_abap_unit_assert=>assert_equals( exp = VALUE zcl_known_removal=>names( ( `a` ) ( `b` ) ) act = NEW zcl_known_removal( )->sorted_names( ) ).
  ENDMETHOD.

  METHOD first_person.
    cl_abap_unit_assert=>assert_equals( exp = VALUE zcl_known_removal=>person( id = 1 name = `Ada` ) act = NEW zcl_known_removal( )->first_person( ) ).
  ENDMETHOD.

  METHOD first_name.
    cl_abap_unit_assert=>assert_equals( exp = `Ada` act = NEW zcl_known_removal( )->first_name( ) ).
  ENDMETHOD.

  METHOD countdown.
    cl_abap_unit_assert=>assert_equals( exp = 3 act = NEW zcl_known_removal( )->countdown( 3 ) ).
  ENDMETHOD.
ENDCLASS.
